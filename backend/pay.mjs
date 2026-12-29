// Payments (Waffo Pancake, owner-approved store STO_0OqakOUTiAyM1IiEN9vZRQ).
// Sales opened 2026-12-29 by owner decision. Live keys per environment:
// preview charges with the sandbox PAYMENT_TEST_* keys, production with the
// live PAYMENT_MERCHANT_ID / PAYMENT_PRIVATE_KEY. Keys never appear in code.
import { WaffoPancake } from "@waffo/pancake-ts";
import { json, rateLimit, getIp, newId, nowIso } from "./util.mjs";
import { sessionUser } from "./auth.mjs";

// Locked pricing contract (owner, 2026-12-29). tier -> {product, amount_cents, period}.
const TIERS = {
  pro: { product: "PROD_1NRwo8oQIvVlqnsnFBbQSO", amountCents: 599, period: "monthly", planId: "pro_monthly", kind: "subscription" },
  "pro-annual": { product: "PROD_5oF3B965KafVS6MArPYzVA", amountCents: 3900, period: "yearly", planId: "pro_yearly", kind: "subscription" },
  "pro-lifetime": { product: "PROD_4emqwVZ43Z57mslKIvkkTm", amountCents: 4900, period: "one_time", planId: "pro_lifetime", kind: "onetime" },
};

const OLD_STORE = "STO_4tOJP302Qf20SZvrdrgG1H"; // retired 2026-12-29; never charged again

function payKeys(env) {
  if (env.SHIPSITE_ENVIRONMENT === "production") {
    return {
      merchantId: env.PAYMENT_MERCHANT_ID,
      privateKey: env.PAYMENT_PRIVATE_KEY,
      mode: "live",
    };
  }
  return {
    merchantId: env.PAYMENT_TEST_MERCHANT_ID,
    privateKey: env.PAYMENT_TEST_PRIVATE_KEY,
    mode: "test",
  };
}

function client(env) {
  const keys = payKeys(env);
  if (!keys.merchantId || !keys.privateKey) return null;
  return new WaffoPancake({ merchantId: keys.merchantId, privateKey: keys.privateKey });
}

/** Pro entitlement today: ad-free and no MP3 length cap. Batch analysis and
 * CSV/Rekordbox/Serato export are NOT shipped, so they stay false for every
 * tier (owner compliance requirement, orq_r3zacy61m0). */
const PRO_LIMITS = { batch: false, dj_exports: false, wav_export: false, mp3_cap_minutes: 0 };
const FREE_LIMITS = { batch: false, dj_exports: false, wav_export: false, mp3_cap_minutes: 10 };

async function entitlement(db, request) {
  const user = await sessionUser(db, request);
  if (!user) return { tier: "free", limits: FREE_LIMITS };
  try {
    const row = await db
      .prepare(
        "SELECT plan_id, status, expires_at FROM orders WHERE user_id = ? AND status IN ('active','paid') ORDER BY created_at DESC LIMIT 1"
      )
      .bind(user.userId)
      .first();
    if (row && row.expires_at && Number(row.expires_at) < Date.now()) {
      return { tier: "free", limits: FREE_LIMITS };
    }
    if (row && row.plan_id && row.plan_id !== "free") {
      return { tier: "pro", plan: row.plan_id, limits: PRO_LIMITS };
    }
  } catch {
    /* free tier on any storage problem */
  }
  return { tier: "free", limits: FREE_LIMITS };
}

async function grantOrder(db, { store, mode, providerOrderId, userId, planId, status, expiresAt }) {
  // Idempotent per provider order: the first event wins, replays return false.
  if (!providerOrderId) return false;
  const dedupe = await db
    .prepare("INSERT INTO webhook_events (id, processed_at) VALUES (?, ?) ON CONFLICT (id) DO NOTHING")
    .bind(`${store}:${mode}:${providerOrderId}`, nowIso())
    .run();
  if (!dedupe.meta.changes) return false;
  if (userId && status) {
    await db
      .prepare(
        "INSERT INTO orders (id, user_id, plan_id, provider_ref, status, amount_cents, created_at) VALUES (?, ?, ?, ?, ?, ?, ?) " +
          "ON CONFLICT (provider_ref) DO UPDATE SET status = excluded.status, plan_id = excluded.plan_id"
      )
      .bind(newId("ord_"), userId, planId, providerOrderId, status, null, Date.now())
      .run();
  }
  return true;
}

async function revokeOrder(db, providerOrderId) {
  if (!providerOrderId) return;
  await db.prepare("UPDATE orders SET status = 'revoked' WHERE provider_ref = ?").bind(providerOrderId).run();
}

/** The buyer's stored order for a provider order id (binds grant to this project's own checkout). */
async function orderUser(db, providerOrderId) {
  const row = await db
    .prepare("SELECT user_id, plan_id FROM orders WHERE provider_ref = ? LIMIT 1")
    .bind(providerOrderId)
    .first();
  return row || null;
}

export async function handlePay(request, env, url, path) {
  const db = env.DB;

  if (path === "/api/pay/plan") {
    if (!rateLimit(`plan:${getIp(request)}`, 120, 60000)) return json({ error: "too_many_requests" }, 429);
    return json(await entitlement(db, request));
  }

  if (path === "/api/pay/status") {
    const keys = payKeys(env);
    return json({
      keysBound: Boolean(keys.merchantId && keys.privateKey),
      mode: keys.mode,
      project: env.SHIPSITE_PROJECT_ID || null,
      store: env.WAFFO_STORE_ID || null,
      products: TIERS.pro ? [TIERS.pro.product, TIERS["pro-annual"].product, TIERS["pro-lifetime"].product] : [],
    });
  }

  if (path === "/api/pay/checkout") {
    if (!rateLimit(`checkout:${getIp(request)}`, 6, 60000)) return json({ error: "too_many_requests" }, 429);
    if (env.WAFFO_STORE_ID === OLD_STORE) return json({ error: "store_retired" }, 503);
    const tier = TIERS[url.searchParams.get("plan") || ""];
    if (!tier) return json({ error: "unknown_plan" }, 400);
    const waffo = client(env);
    if (!waffo) return json({ error: "api_key_missing" }, 503);
    const user = await sessionUser(db, request);
    if (!user) {
      // Start Google sign-in, then come back to the pricing page's buy flow.
      return Response.redirect(new URL("/api/auth/google/start?returnTo=%2Fpricing%2F", url.origin).href, 302);
    }
    // Persist the opaque order before any redirect, bound to buyer, project,
    // store, tier, period and approved amount (payments contract).
    const orderId = newId("ord_");
    await db
      .prepare(
        "INSERT INTO orders (id, user_id, plan_id, provider_ref, status, amount_cents, created_at) VALUES (?, ?, ?, ?, 'pending', ?, ?)"
      )
      .bind(orderId, user.userId, tier.planId, orderId, tier.amountCents, Date.now())
      .run();
    let result;
    try {
      result = await waffo.checkout.authenticated.create({
        storeId: env.WAFFO_STORE_ID,
        productId: tier.product,
        currency: "USD",
        buyerIdentity: user.userId,
        buyerEmail: user.email || undefined,
        successUrl: new URL("/pricing/?checkout=return", url.origin).href,
        orderMerchantExternalId: orderId,
        metadata: {
          shipsite_project_id: env.SHIPSITE_PROJECT_ID || "",
          shipsite_tier_id: tier.planId,
          store: env.WAFFO_STORE_ID || "",
        },
      });
    } catch (error) {
      console.error("waffo_checkout_error", error?.message);
      await db.prepare("UPDATE orders SET status = 'failed' WHERE id = ?").bind(orderId).run();
      return json({ error: "checkout_failed" }, 502);
    }
    const sessionRef = result?.orderId || result?.checkoutSessionId || result?.id || "";
    if (sessionRef) {
      await db
        .prepare("UPDATE orders SET provider_ref = ? WHERE id = ?")
        .bind(sessionRef, orderId)
        .run();
    }
    const checkoutUrl = result?.checkoutUrl;
    if (!checkoutUrl) return json({ error: "checkout_failed" }, 502);
    return Response.redirect(checkoutUrl, 302);
  }

  if (path === "/api/pay/webhook") {
    if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
    const waffo = client(env);
    if (!waffo) return json({ error: "api_key_missing" }, 503);
    const raw = await request.text();
    let event;
    try {
      event = waffo.webhooks.verify(raw, request.headers.get("x-waffo-signature") || "");
    } catch {
      // Bad signature: acknowledge nothing, no side effects.
      return json({ error: "invalid_signature" }, 400);
    }
    const type = event?.type || "";
    const data = event?.data || {};
    const store = data.storeId || env.WAFFO_STORE_ID || "";
    const mode = payKeys(env).mode;
    const providerOrderId = data.orderId || data.originOrderId || "";
    const tierByProduct = Object.values(TIERS).find((t) => t.product === (data.productId || ""));
    const planId = tierByProduct?.planId || data.metadata?.shipsite_tier_id || "pro_monthly";
    const isPro = (data.productId || data.metadata?.shipsite_tier_id || planId) !== "free";
    const handled = [
      "order.completed",
      "checkout.completed",
      "subscription.activated",
      "subscription.payment_succeeded",
      "subscription.renewed",
      "subscription.recovered",
      "subscription.plan_changed",
      "subscription.canceled",
      "subscription.canceling",
      "subscription.past_due",
      "refund.succeeded",
    ];
    if (!handled.includes(type)) return json({ received: true });
    try {
      const active =
        type === "order.completed" ||
        type === "checkout.completed" ||
        type === "subscription.activated" ||
        type === "subscription.payment_succeeded" ||
        type === "subscription.renewed" ||
        type === "subscription.recovered" ||
        type === "subscription.plan_changed";
      if (!active) {
        // canceling keeps access until the period ends; canceled/past_due/refunded revoke now.
        if (type !== "subscription.canceling") await revokeOrder(db, providerOrderId);
        return json({ received: true });
      }
      const known = await orderUser(db, providerOrderId);
      const userId = known?.user_id || null;
      const granted = await grantOrder(db, {
        store,
        mode,
        providerOrderId,
        userId,
        planId,
        status: "active",
      });
      if (granted && !userId) {
        // No local checkout row joined this provider order: never infer a buyer.
        await db.prepare("UPDATE orders SET status = 'unclaimed' WHERE provider_ref = ?").bind(providerOrderId).run();
      }
      return json({ received: true });
    } catch (error) {
      console.error("waffo_webhook_error", type, error?.message);
      return json({ error: "server_error" }, 500);
    }
  }

  return json({ error: "not_found" }, 404);
}
