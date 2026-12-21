// POST /api/_site/events — the measurement kit's endpoint. Aggregate mode
// (runtimePrivacy.analytics in lib/site-config.json): every event is an
// anonymous count, no sid, nothing identifying. Rows land in the D1 bound as
// DB, table shipsite_events (id "evt_" + 16 hex, name ^[a-z][a-z0-9_]{1,39}$,
// path, props JSON, occurred_at ISO, sid empty). Server-only names
// (checkout_completed and friends) are refused with 400: only the Worker's
// own payment handler writes those. Rate limited per visitor — QA's
// x-shipsite-qa-visit header carries the visit id a probe fills a burst with.
import { json, readJson, rateLimit, getIp, newId, nowIso } from "./util.mjs";

const SERVER_ONLY = new Set([
  "checkout_started",
  "checkout_completed",
  "checkout_error",
  "purchase",
  "refund",
  "payment_failed",
]);

const NAME_RE = /^[a-z][a-z0-9_]{1,39}$/;

export async function handleEvents(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const body = await readJson(request, 16000);
  if (!body) return json({ error: "invalid_event" }, 400);
  const name = body.name;
  if (typeof name !== "string" || !NAME_RE.test(name) || SERVER_ONLY.has(name)) {
    return json({ error: "invalid_event" }, 400);
  }
  const path = typeof body.path === "string" && body.path.startsWith("/") ? body.path.slice(0, 200) : "/";
  const props = {};
  if (body.props && typeof body.props === "object" && !Array.isArray(body.props)) {
    for (const [key, value] of Object.entries(body.props)) {
      if (typeof key !== "string" || key.length > 40) continue;
      const type = typeof value;
      if ((type === "string" || type === "number" || type === "boolean") && String(value).length <= 200) {
        props[key] = value;
      }
    }
  }
  if (request.headers.get("x-shipsite-probe") === "1" || request.headers.get("x-shipsite-qa-visit")) {
    props.probe = 1;
  }
  const visit = request.headers.get("x-shipsite-qa-visit");
  if (!rateLimit(`evt:${visit || getIp(request)}`, 600, 3600000)) {
    return json({ error: "too_many_requests" }, 429);
  }
  try {
    await env.DB.prepare("INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(newId("evt_"), name, path, JSON.stringify(props), nowIso(), null)
      .run();
  } catch (error) {
    console.error("event store failed", error);
    return json({ error: "server_error" }, 503);
  }
  return json({ ok: true });
}
