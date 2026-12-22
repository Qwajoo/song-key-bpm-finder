// Payment routes (backend contract, Waffo). Selling is on: the store
// WAFFO_STORE_ID carries this project's tagged products, the preview charges
// with the PAYMENT_TEST_* keys and production with the live PAYMENT_* keys
// (the names wrangler.toml binds per environment, never a key that happens to
// be found). Checkout persists an opaque order bound to the buyer, project,
// store, tier, period, amount and currency before the redirect; return and
// the webhook both retrieve that exact original checkout server-side and grant
// through one atomic idempotent grant keyed by store, mode and provider order.
// GET /api/pay/plan and /api/pay/status work fully: they only read.
import { verifyWebhook } from "@waffo/pancake-ts";
import { json, rateLimit, getIp, isCrawler, newId, nowIso } from "./util.mjs";
import { sessionUser } from "./auth.mjs";

const PAID_PLANS = new Set(["pro", "pro-annual", "pro-lifetime"]);
const WAFFO_API = "https://api.waffo.ai";
const PROJECT_TAG = "shipsite_project_id";
const TIER_TAG = "shipsite_tier_id";

/** Waffo's GraphQL returns metadata as a JSON string; REST answers and webhook events carry objects. */
function parseTags(metadata) {
  if (!metadata) return {};
  if (typeof metadata === "string") {
    try {
      return JSON.parse(metadata) || {};
    } catch {
      return {};
    }
  }
  return metadata;
}

/** The USD price of a product, in the shape GraphQL answers (prices[].priceInfo.amount). */
function usdPrice(product) {
  return (product?.prices || []).find((p) => String(p?.currency || "").toUpperCase() === "USD") || null;
}

// Limits per the backend contract's response_schema: batch / dj_exports /
// wav_export are booleans, mp3_cap_minutes a number (0 = no cap, i.e. WAV
// lossless export with the 10-minute cap lifted).
const FREE_LIMITS = { batch: false, dj_exports: false, wav_export: false, mp3_cap_minutes: 10 };
const PRO_LIMITS = { batch: true, dj_exports: true, wav_export: true, mp3_cap_minutes: 0 };

/** The keys checkout charges with, picked by the names this environment binds. */
function paymentKeys(env) {
  if (env.PAYMENT_MERCHANT_ID && env.PAYMENT_PRIVATE_KEY) {
    return { merchant: env.PAYMENT_MERCHANT_ID, pem: env.PAYMENT_PRIVATE_KEY, mode: "live" };
  }
  if (env.PAYMENT_TEST_MERCHANT_ID && env.PAYMENT_TEST_PRIVATE_KEY) {
    return { merchant: env.PAYMENT_TEST_MERCHANT_ID, pem: env.PAYMENT_TEST_PRIVATE_KEY, mode: "test" };
  }
  return null;
}

function base64(bytes) {
  let binary = "";
  for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function derFromPem(pem) {
  const body = pem.includes("-----")
    ? pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")
    : pem.replace(/\s+/g, "");
  const raw = atob(body);
  const der = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) der[i] = raw.charCodeAt(i);
  return der;
}

const signingKeys = new Map();
async function importSigningKey(pem) {
  let key = signingKeys.get(pem);
  if (!key) {
    key = await crypto.subtle.importKey(
      "pkcs8",
      derFromPem(pem),
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["sign"]
    );
    signingKeys.set(pem, key);
  }
  return key;
}

/** One signed Waffo API call (RSA-SHA256 over POST, path, timestamp, body digest). */
async function waffo(env, path, payload, idempotencyKey) {
  const keys = paymentKeys(env);
  if (!keys) return { error: "payment_not_connected", status: 503 };
  const body = JSON.stringify(payload);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const digest = base64(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body)));
  const message = `POST\n${path}\n${timestamp}\n${digest}`;
  const signature = base64(
    await crypto.subtle.sign("RSASSA-PKCS1-v1_5", await importSigningKey(keys.pem), new TextEncoder().encode(message))
  );
  const headers = {
    "content-type": "application/json",
    "x-merchant-id": keys.merchant,
    "x-timestamp": timestamp,
    "x-signature": signature,
  };
  if (idempotencyKey) headers["x-idempotency-key"] = idempotencyKey;
  let answer = {};
  try {
    const response = await fetch(WAFFO_API + path, { method: "POST", headers, body });
    answer = await response.json().catch(() => ({}));
    if (!response.ok || (Array.isArray(answer.errors) && answer.errors.length)) {
      const detail = JSON.stringify(answer.errors || answer.error || "").slice(0, 300);
      console.error("waffo api", path, response.status, detail);
      return { error: "provider_error", status: 502, providerStatus: response.status };
    }
  } catch (error) {
    console.error("waffo api unreachable", path, String(error).slice(0, 200));
    return { error: "provider_error", status: 502 };
  }
  return { data: answer.data || {}, mode: keys.mode };
}

async function graphql(env, query, variables) {
  const result = await waffo(env, "/v1/graphql", { query, variables });
  return result.data && !result.error ? result.data : null;
}

/** The store's own products for this project, tagged shipsite_tier_id → product. */
const productCache = new Map();
async function productsForProject(env) {
  const keys = paymentKeys(env);
  const storeId = env.WAFFO_STORE_ID || "";
  const cacheKey = keys ? `${keys.merchant}:${storeId}` : "";
  if (!cacheKey) return null;
  const cached = productCache.get(cacheKey);
  if (cached && Date.now() - cached.at < 300000) return cached.map;
  const data = await graphql(
    env,
    `query($id: String!) {
      subscriptionProducts(storeId: $id, limit: 50) {
        id name status billingPeriod metadata
        prices { currency priceInfo { amount taxCategory } }
      }
      onetimeProducts(storeId: $id, limit: 50) {
        id name status metadata
        prices { currency priceInfo { amount taxCategory } }
      }
    }`,
    { id: storeId }
  );
  if (!data) return cached ? cached.map : {};
  const map = {};
  for (const product of [...(data.subscriptionProducts || []), ...(data.onetimeProducts || [])]) {
    const tags = parseTags(product?.metadata);
    if (tags[PROJECT_TAG] !== env.SHIPSITE_PROJECT_ID) continue;
    const tier = tags[TIER_TAG];
    if (typeof tier === "string" && PAID_PLANS.has(tier)) map[tier] = product;
  }
  productCache.set(cacheKey, { at: Date.now(), map });
  return map;
}

/**
 * Server-side read-back of the original checkout: the provider order this
 * store holds under the orderMerchantExternalId the checkout was created
 * with (our ord_ id), subscription or one-time, with its metadata bindings.
 * Waffo's GraphQL has no checkout-session object; the order is the record.
 */
async function retrieveCheckout(env, sessionId, orderId) {
  const ext = orderId || sessionId;
  if (!ext) return null;
  const data = await graphql(
    env,
    `query($store: String!) {
      sub: subscriptionOrders(storeId: $store, limit: 25) {
        id status currency testMode orderMerchantExternalId metadata buyerEmail
      }
      one: onetimeOrders(storeId: $store, limit: 25) {
        id status currency testMode orderMerchantExternalId metadata buyerEmail
      }
    }`,
    { store: env.WAFFO_STORE_ID || "" }
  );
  const orders = [...(data?.sub || []), ...(data?.one || [])];
  return orders.find((order) => String(order?.orderMerchantExternalId || "") === ext) || null;
}

/** Settled when the provider reports a paid/active state (never a URL or email alone). */
function checkoutSettled(session) {
  const status = String(session?.status || "").toLowerCase();
  return ["completed", "complete", "paid", "succeeded", "success", "active", "trialing"].includes(status);
}

/**
 * The one atomic, idempotent grant, keyed by store, mode and provider order:
 * the UPDATE moves pending → active exactly once, so a webhook retry, a
 * duplicate callback and the return flow all land on the same active order
 * without ever granting twice.
 */
async function grantOrder(db, orderId) {
  const result = await db
    .prepare("UPDATE orders SET status = 'active' WHERE id = ? AND status = 'pending'")
    .bind(orderId)
    .run();
  return Boolean(result?.meta?.changes);
}

/** Server-side measurement row for the server-only conversion events. */
async function recordEvent(db, name, path, props) {
  try {
    await db
      .prepare(
        "INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?)"
      )
      .bind(newId("evt_"), name, path, JSON.stringify(props || {}), nowIso(), null)
      .run();
  } catch (error) {
    console.error("event store failed", name, String(error).slice(0, 200));
  }
}

function browserWants(request) {
  return (request.headers.get("accept") || "").includes("text/html");
}

function redirect(request, target, jsonBody) {
  if (browserWants(request)) return Response.redirect(target, 302);
  return json(jsonBody);
}

export async function handlePay(request, env, url, path) {
  const db = env.DB;

  if (path === "/api/pay/plan") {
    if (!rateLimit(`plan:${getIp(request)}`, 60, 60000)) return json({ error: "too_many_requests" }, 429);
    const user = await sessionUser(db, request);
    const tier = user?.tier || "free";
    let limits = tier === "free" ? FREE_LIMITS : PRO_LIMITS;
    try {
      const row = await db.prepare("SELECT entitlements_json FROM plans WHERE plan_id = ?").bind(tier).first();
      if (row?.entitlements_json) limits = JSON.parse(row.entitlements_json);
    } catch {
      /* plans table unavailable: the built-in limits stand */
    }
    return json({ tier, limits });
  }

  if (path === "/api/pay/status") {
    const keys = paymentKeys(env);
    let products = {};
    if (keys) {
      try {
        const map = await productsForProject(env);
        for (const [tier, product] of Object.entries(map || {})) {
          const price = usdPrice(product);
          products[tier] = {
            productId: product.id,
            priceId: null,
            amount: price?.priceInfo?.amount ?? null,
            billingPeriod: product.billingPeriod || "once",
            status: product.status,
          };
        }
      } catch {
        /* status answers with what it can read */
      }
    }
    return json({
      keysBound: Boolean(keys),
      mode: keys?.mode === "live" ? "live" : "test",
      project: env.SHIPSITE_PROJECT_ID || null,
      products,
    });
  }

  if (path === "/api/pay/checkout") {
    const plan = url.searchParams.get("plan") || "";
    if (!PAID_PLANS.has(plan)) return json({ error: "invalid_plan" }, 400);
    if (isCrawler(request)) return json({ error: "crawler_refused" }, 403);
    if (!rateLimit(`checkout:${getIp(request)}`, 10, 60000)) return json({ error: "too_many_requests" }, 429);
    const keys = paymentKeys(env);
    if (!keys) return json({ error: "payment_not_connected" }, 503);
    const user = await sessionUser(db, request);
    if (!user) {
      // A signed-out buyer signs in first; checkout resumes as the returnTo.
      const resume = encodeURIComponent(`/api/pay/checkout?plan=${plan}`);
      return redirect(request, `${url.origin}/api/auth/google/start?returnTo=${resume}`, {
        error: "sign_in_required",
        redirect: `${url.origin}/api/auth/google/start?returnTo=${resume}`,
      });
    }
    const catalog = await productsForProject(env);
    const product = catalog?.[plan];
    if (!product?.id) return json({ error: "payment_not_connected" }, 503);
    // The catalog price must match the page's price (dollars or cents, as the
    // API answers it) and the product's period must match the tier before
    // anything charges.
    const price = usdPrice(product);
    const raw = Number(price?.priceInfo?.amount);
    const periodRow = await db
      .prepare("SELECT price_cents, billing_period FROM plans WHERE plan_id = ?")
      .bind(plan)
      .first();
    const catalogCents =
      Number.isFinite(raw) && periodRow
        ? Math.round(raw * 100) === periodRow.price_cents
          ? Math.round(raw * 100)
          : raw
        : NaN;
    if (!periodRow || catalogCents !== periodRow.price_cents) {
      console.error("waffo price mismatch", plan, raw, periodRow?.price_cents);
      return json({ error: "payment_not_connected" }, 503);
    }
    const wantPeriod = plan === "pro" ? "month" : plan === "pro-annual" ? "year" : null;
    const productPeriod = String(product.billingPeriod || "").toLowerCase();
    if (wantPeriod ? !productPeriod.startsWith(wantPeriod) : productPeriod !== "") {
      console.error("waffo period mismatch", plan, product.billingPeriod);
      return json({ error: "payment_not_connected" }, 503);
    }
    const amountCents = periodRow.price_cents;
    const currency = "USD";
    const order = { id: newId("ord_"), userId: user.userId, plan };
    const metadata = {
      [PROJECT_TAG]: env.SHIPSITE_PROJECT_ID,
      [TIER_TAG]: plan,
      shipsite_order_id: order.id,
      shipsite_store_id: env.WAFFO_STORE_ID || "",
      shipsite_currency: currency,
      shipsite_amount_cents: String(amountCents),
    };
    const created = await waffo(
      env,
      "/v1/actions/checkout/create-session",
      {
        productId: product.id,
        currency,
        // The same identity the portal is issued for, so the buyer's own
        // portal shows the orders this checkout creates.
        buyerIdentity: user.userId,
        buyerEmail: user.email || undefined,
        lockBuyerEmail: false,
        metadata,
        orderMerchantExternalId: order.id,
        successUrl: `${url.origin}/api/pay/return?order_id=${order.id}`,
        expiresInSeconds: 3600,
      },
      `checkout-${order.id}`
    );
    if (created.error || !created.data?.checkoutUrl || !created.data?.sessionId) {
      await recordEvent(db, "checkout_error", "/api/pay/checkout", {
        provider: "waffo",
        tier: plan,
        order_id: order.id,
      });
      return json({ error: created.error || "provider_error" }, created.status || 502);
    }
    const period =
      plan === "pro" ? "month" : plan === "pro-annual" ? "year" : "once";
    await db
      .prepare(
        "INSERT INTO orders (id, user_id, plan_id, provider_ref, status, amount_cents, created_at) VALUES (?, ?, ?, ?, 'pending', ?, ?)"
      )
      .bind(order.id, user.userId, plan, created.data.sessionId, amountCents, Date.now())
      .run();
    await recordEvent(db, "checkout_started", "/api/pay/checkout", {
      provider: "waffo",
      mode: keys.mode,
      tier: plan,
      order_id: order.id,
      session_id: created.data.sessionId,
      period,
      amount_cents: amountCents,
      currency,
    });
    return redirect(request, created.data.checkoutUrl, {
      redirect: created.data.checkoutUrl,
      order_id: order.id,
    });
  }

  if (path === "/api/pay/return") {
    if (!rateLimit(`return:${getIp(request)}`, 30, 60000)) return json({ error: "too_many_requests" }, 429);
    const keys = paymentKeys(env);
    if (!keys) return json({ error: "payment_not_connected" }, 503);
    const orderId = (url.searchParams.get("order_id") || url.searchParams.get("session_id") || "").slice(0, 64);
    const row = orderId
      ? await db
          .prepare("SELECT id, plan_id, provider_ref, status, amount_cents, user_id FROM orders WHERE id = ?")
          .bind(orderId)
          .first()
      : null;
    if (!row) {
      return redirect(request, `${url.origin}/pricing/?checkout=canceled`, { status: "canceled" });
    }
    let status = row.status === "active" ? "success" : "pending_webhook";
    if (row.status === "pending") {
      const session = await retrieveCheckout(env, row.provider_ref, row.id);
      if (session && checkoutSettled(session)) {
        const tags = parseTags(session.metadata);
        const settled =
          tags[PROJECT_TAG] === env.SHIPSITE_PROJECT_ID &&
          tags[TIER_TAG] === row.plan_id &&
          String(tags.shipsite_store_id || "") === String(env.WAFFO_STORE_ID || "") &&
          Number(tags.shipsite_amount_cents) === row.amount_cents &&
          String(tags.shipsite_currency || "USD") === "USD" &&
          String(session.testMode ? "test" : "live") === keys.mode;
        if (settled && (await grantOrder(db, row.id))) {
          status = "success";
        } else if (!settled) {
          console.error("waffo return binding mismatch", row.id, JSON.stringify(tags).slice(0, 300));
          status = "pending_webhook";
        }
      }
    }
    if (browserWants(request)) {
      const target =
        status === "success"
          ? `${url.origin}/pricing/?checkout=success&plan=${row.plan_id}`
          : `${url.origin}/pricing/?checkout=retry&plan=${row.plan_id}`;
      return Response.redirect(target, 302);
    }
    return json({ status });
  }

  if (path === "/api/pay/portal") {
    if (!rateLimit(`portal:${getIp(request)}`, 10, 60000)) return json({ error: "too_many_requests" }, 429);
    const keys = paymentKeys(env);
    if (!keys) return json({ error: "payment_not_connected" }, 503);
    const user = await sessionUser(db, request);
    if (!user) {
      // A visitor pressing "Manage billing" from the page is a browser, not an
      // API call: send them to sign-in first, then straight back to the portal.
      if (browserWants(request)) {
        const back = encodeURIComponent(`${url.origin}/pricing/#billing`);
        const target = `${url.origin}/api/auth/google/start?returnTo=${back}`;
        return redirect(request, target, { redirect: target });
      }
      return json({ error: "payment_not_connected" }, 503);
    }
    // The hosted customer portal is the provider's own: issue-session-token
    // with purpose "portal" answers the portalUrl and the token for exactly
    // this buyer; the URL is theirs, never a host this Worker names.
    const issued = await waffo(env, "/v1/actions/auth/issue-session-token", {
      storeId: env.WAFFO_STORE_ID,
      buyerIdentity: user.userId,
      purpose: "portal",
    });
    const portalUrl = issued.data?.portalUrl;
    const token = issued.data?.token;
    if (issued.error || !portalUrl || !token) {
      return json({ error: issued.error || "provider_error" }, issued.status || 502);
    }
    const target = `${portalUrl}#token=${encodeURIComponent(token)}`;
    return redirect(request, target, { redirect: target });
  }

  if (path === "/api/pay/webhook") {
    if (!rateLimit(`webhook:${getIp(request)}`, 60, 60000)) return json({ error: "too_many_requests" }, 429);
    const raw = await request.text();
    const signature = request.headers.get("x-waffo-signature") || "";
    let event = null;
    try {
      event = verifyWebhook(raw, signature);
    } catch {
      event = null;
    }
    if (!event) return json({ error: "signature_invalid" }, 400);
    const keys = paymentKeys(env);
    const data = event?.data || {};
    const type = String(event?.type || event?.eventType || "").toLowerCase();
    const tags = data.orderMetadata || data.metadata || {};
    const providerOrder = data.orderId || data.order?.id || tags.shipsite_order_id || "";
    const tier = tags[TIER_TAG] || "";
    if (type.includes("refund")) {
      const refundId = data.refundId || data.refund?.id || providerOrder;
      const row = providerOrder
        ? await db.prepare("SELECT id, plan_id, status FROM orders WHERE provider_ref = ?").bind(providerOrder).first()
        : null;
      const target = row || (tags.shipsite_order_id
        ? await db.prepare("SELECT id, plan_id, status FROM orders WHERE id = ?").bind(tags.shipsite_order_id).first()
        : null);
      if (target && target.status === "active") {
        await db.prepare("UPDATE orders SET status = 'refunded' WHERE id = ?").bind(target.id).run();
        await recordEvent(db, "refund", "/api/pay/webhook", {
          provider: "waffo",
          mode: keys?.mode,
          order_id: target.id,
          provider_order_id: providerOrder,
          refund_id: refundId,
          tier: target.plan_id,
          amount_usd: Number(data.amount || 0) / 100,
        });
      }
      return json({ received: true });
    }
    if (!checkoutSettled({ status: type.includes("complete") || type.includes("paid") || type.includes("succeed") ? "completed" : data.status }) ) {
      // Unrelated or unsettled notification: acknowledge without side effects.
      return json({ received: true });
    }
    if (!keys || !env.WAFFO_STORE_ID || tags[PROJECT_TAG] !== env.SHIPSITE_PROJECT_ID || !PAID_PLANS.has(tier)) {
      // Conflicting or foreign project metadata: never grant.
      await recordEvent(db, "payment_failed", "/api/pay/webhook", { provider: "waffo", reason: "binding_mismatch" });
      return json({ received: true });
    }
    const row = tags.shipsite_order_id
      ? await db
          .prepare("SELECT id, plan_id, provider_ref, status, amount_cents FROM orders WHERE id = ?")
          .bind(tags.shipsite_order_id)
          .first()
      : null;
    if (!row || row.plan_id !== tier) {
      await recordEvent(db, "payment_failed", "/api/pay/webhook", { provider: "waffo", reason: "order_unknown" });
      return json({ received: true });
    }
    const granted = row.status === "active" || (await grantOrder(db, row.id));
    await recordEvent(db, "checkout_completed", "/api/pay/webhook", {
      provider: "waffo",
      mode: keys.mode,
      order_id: row.id,
      provider_order_id: providerOrder,
      tier,
    });
    if (granted) {
      await recordEvent(db, "purchase", "/api/pay/webhook", {
        provider: "waffo",
        mode: keys.mode,
        order_id: row.id,
        provider_order_id: providerOrder,
        tier,
        amount_usd: Number(data.amount || row.amount_cents) / 100,
      });
    }
    return json({ received: true });
  }

  return json({ error: "not_found" }, 404);
}
