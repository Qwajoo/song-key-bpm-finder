// Payment routes (backend contract, Waffo). The site sells nothing yet:
// release_authority.public_sales is false and no provider catalog (store,
// products, prices, webhook) exists, so checkout, return and portal answer
// 503 payment_not_connected without starting anything, and a correctly
// signed webhook is verified and then answered honestly, writing nothing.
// GET /api/pay/plan and /api/pay/status work fully: they only read.
import { verifyWebhook } from "@waffo/pancake-ts";
import { json, rateLimit, getIp, isCrawler } from "./util.mjs";
import { sessionUser } from "./auth.mjs";

const PAID_PLANS = new Set(["pro_monthly", "pro_yearly", "pro_lifetime"]);

// Limits per the backend contract's response_schema: batch / dj_exports /
// wav_export are booleans, mp3_cap_minutes a number (0 = no cap, i.e. WAV
// lossless export with the 10-minute cap lifted).
const FREE_LIMITS = { batch: false, dj_exports: false, wav_export: false, mp3_cap_minutes: 10 };
const PRO_LIMITS = { batch: true, dj_exports: true, wav_export: true, mp3_cap_minutes: 0 };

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
    const live = Boolean(env.PAYMENT_MERCHANT_ID && env.PAYMENT_PRIVATE_KEY);
    const test = Boolean(env.PAYMENT_TEST_MERCHANT_ID && env.PAYMENT_TEST_PRIVATE_KEY);
    return json({
      keysBound: Boolean(live || test),
      mode: live ? "live" : "test",
      project: env.SHIPSITE_PROJECT_ID || null,
      products: {},
    });
  }

  if (path === "/api/pay/checkout") {
    const plan = url.searchParams.get("plan") || "";
    if (!PAID_PLANS.has(plan)) return json({ error: "invalid_plan" }, 400);
    if (isCrawler(request)) return json({ error: "crawler_refused" }, 403);
    if (!rateLimit(`checkout:${getIp(request)}`, 10, 60000)) return json({ error: "too_many_requests" }, 429);
    return json({ error: "payment_not_connected" }, 503);
  }

  if (path === "/api/pay/return") {
    if (!rateLimit(`return:${getIp(request)}`, 30, 60000)) return json({ error: "too_many_requests" }, 429);
    return json({ error: "payment_not_connected" }, 503);
  }

  if (path === "/api/pay/portal") {
    if (!rateLimit(`portal:${getIp(request)}`, 10, 60000)) return json({ error: "too_many_requests" }, 429);
    const user = await sessionUser(db, request);
    if (!user) return json({ error: "payment_not_connected" }, 503);
    return json({ error: "payment_not_connected" }, 503);
  }

  if (path === "/api/pay/webhook") {
    if (!rateLimit(`webhook:${getIp(request)}`, 60, 60000)) return json({ error: "too_many_requests" }, 429);
    const raw = await request.text();
    const signature = request.headers.get("x-waffo-signature") || "";
    let valid = false;
    try {
      valid = Boolean(verifyWebhook(raw, signature));
    } catch {
      valid = false;
    }
    if (!valid) return json({ error: "signature_invalid" }, 400);
    return json({ error: "payment_not_connected" }, 503);
  }

  return json({ error: "not_found" }, 404);
}
