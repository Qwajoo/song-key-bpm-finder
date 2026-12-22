// POST /api/_site/contact — the contact form's storage. Messages go into the
// D1 bound as DB (table shipsite_contact_messages) in the platform's standard
// shape: id "msg_" + 16 hex, the page path, one JSON payload with name, email
// and message, created_at. Nothing is emailed or forwarded anywhere else.
// Contract: message 1-5000 characters required, email optional but validated,
// 5 messages per IP per 10 minutes, success {"ok":true}.
import { json, readJson, rateLimit, getIp, validEmail, newId } from "./util.mjs";

const MAX_MESSAGE = 5000;

/** The page the visitor sent the form from (its path), defaulting to /contact/. */
function pagePath(request) {
  const referer = request.headers.get("referer");
  if (referer) {
    try {
      return new URL(referer).pathname;
    } catch {
      // fall through to the default
    }
  }
  return "/contact/";
}

export async function handleContact(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const ip = getIp(request);
  if (!rateLimit(`contact:${ip}`, 5, 600000)) return json({ error: "too_many_requests" }, 429);
  const body = await readJson(request, 32000);
  if (!body) return json({ error: "invalid_message" }, 400);
  const message = typeof body.message === "string" ? body.message.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!message || message.length > MAX_MESSAGE) return json({ error: "invalid_message" }, 400);
  if (email && !validEmail(email)) return json({ error: "invalid_message" }, 400);
  try {
    await env.DB.prepare(
      "INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?, ?, ?, ?)"
    )
      .bind(newId("msg_"), pagePath(request), JSON.stringify({ name: name || null, email: email || null, message }), Date.now())
      .run();
  } catch (error) {
    console.error("contact store failed", error);
    return json({ error: "server_error" }, 503);
  }
  return json({ ok: true });
}
