// Google sign-in routes (backend contract). The owner's Google client secrets
// are not connected yet, so every route answers the contract's
// not-connected behavior honestly: config says sign_in_ready:false, start
// sends a browser to /?sign_in=google_auth_not_configured (scripts get 409)
// and the callback answers 409 sign_in_not_connected — never a 503. The full
// OAuth round-trip below turns itself on once GOOGLE_CLIENT_ID and
// GOOGLE_CLIENT_SECRET reach the Worker.
import {
  json,
  rateLimit,
  getIp,
  readCookie,
  sessionCookie,
  clearedSessionCookie,
  newId,
} from "./util.mjs";

const SESSION_TTL_MS = 30 * 24 * 3600 * 1000;

export function signInReady(env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

async function hmacHex(secret, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return [...new Uint8Array(signature)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** The signed-in visitor (session cookie → sessions → users), with their tier from orders. */
export async function sessionUser(db, request) {
  const sid = readCookie(request);
  if (!sid || !db) return null;
  try {
    const row = await db
      .prepare(
        "SELECT u.id AS user_id, u.email, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?"
      )
      .bind(sid)
      .first();
    if (!row || Number(row.expires_at) < Date.now()) return null;
    const order = await db
      .prepare(
        "SELECT plan_id FROM orders WHERE user_id = ? AND status = 'active' ORDER BY created_at DESC LIMIT 1"
      )
      .bind(row.user_id)
      .first();
    return { userId: row.user_id, email: row.email, tier: order?.plan_id || "free" };
  } catch {
    return null;
  }
}

/** Only same-origin paths may be returned to after sign-in. */
function safeReturnTo(value) {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) return "/";
  return value.slice(0, 200);
}

export async function handleAuth(request, env, url, path) {
  const db = env.DB;

  if (path === "/api/auth/config") {
    const user = await sessionUser(db, request);
    return json({
      sign_in_ready: signInReady(env),
      provider: "google",
      auth_required: false,
      signed_in: Boolean(user),
      ...(user ? { email: user.email, tier: user.tier } : { tier: "free" }),
    });
  }

  if (path === "/api/auth/me") {
    if (!rateLimit(`me:${getIp(request)}`, 60, 60000)) return json({ error: "too_many_requests" }, 429);
    const user = await sessionUser(db, request);
    return json(user ? { signed_in: true, email: user.email, tier: user.tier } : { signed_in: false, tier: "free" });
  }

  if (path === "/api/auth/google/start") {
    if (!rateLimit(`start:${getIp(request)}`, 10, 60000)) return json({ error: "too_many_requests" }, 429);
    const wantsHtml = (request.headers.get("accept") || "").includes("text/html");
    if (!signInReady(env)) {
      if (wantsHtml) {
        return Response.redirect(new URL("/?sign_in=google_auth_not_configured", url.origin).href, 302);
      }
      return json({ error: "google_auth_not_configured" }, 409);
    }
    // Ready path (waits only on the owner's secrets). state carries a random
    // value and an HMAC proof of it plus the return path, verified at callback.
    const raw = newId("").slice(0, 16);
    const returnTo = safeReturnTo(url.searchParams.get("returnTo"));
    const payload = `${raw}|${returnTo}`;
    const proof = await hmacHex(env.GOOGLE_CLIENT_SECRET, payload);
    const auth = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    auth.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
    auth.searchParams.set("redirect_uri", `${url.origin}/api/auth/google/callback`);
    auth.searchParams.set("response_type", "code");
    auth.searchParams.set("scope", "openid email profile");
    auth.searchParams.set("state", `${payload}.${proof}`);
    return Response.redirect(auth.href, 302);
  }

  if (path === "/api/auth/google/callback") {
    if (!rateLimit(`callback:${getIp(request)}`, 10, 60000)) return json({ error: "too_many_requests" }, 429);
    if (!signInReady(env)) return json({ error: "sign_in_not_connected" }, 409);
    const code = url.searchParams.get("code") || "";
    const state = url.searchParams.get("state") || "";
    const sep = state.lastIndexOf(".");
    const payload = sep > 0 ? state.slice(0, sep) : "";
    const proof = sep > 0 ? state.slice(sep + 1) : "";
    const expected = await hmacHex(env.GOOGLE_CLIENT_SECRET, payload);
    const returnTo = payload.includes("|") ? safeReturnTo(payload.slice(payload.indexOf("|") + 1)) : "/";
    if (!code || !payload || proof !== expected) {
      return Response.redirect(new URL("/?sign_in=failed", url.origin).href, 302);
    }
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: `${url.origin}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }),
    });
    if (!tokenResponse.ok) return Response.redirect(new URL("/?sign_in=failed", url.origin).href, 302);
    const token = await tokenResponse.json();
    const idToken = typeof token.id_token === "string" ? token.id_token : "";
    const payloadPart = idToken.split(".")[1] || "";
    let sub = "";
    let email = "";
    try {
      const claims = JSON.parse(atob(payloadPart.replace(/-/g, "+").replace(/_/g, "/")));
      sub = typeof claims.sub === "string" ? claims.sub : "";
      email = typeof claims.email === "string" ? claims.email : "";
    } catch {
      /* undecodable id_token: fall through to the failure redirect */
    }
    if (!sub) return Response.redirect(new URL("/?sign_in=failed", url.origin).href, 302);
    const userId = newId("usr_");
    const now = Date.now();
    await db
      .prepare(
        "INSERT INTO users (id, google_sub, email, created_at) VALUES (?, ?, ?, ?) " +
          "ON CONFLICT (google_sub) DO NOTHING"
      )
      .bind(userId, sub, email, now)
      .run();
    const existing = await db.prepare("SELECT id, email FROM users WHERE google_sub = ?").bind(sub).first();
    const sid = newId("ses_");
    await db
      .prepare("INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)")
      .bind(sid, existing.id, now + SESSION_TTL_MS, now)
      .run();
    return new Response(null, {
      status: 302,
      headers: { Location: new URL(returnTo, url.origin).href, "set-cookie": sessionCookie(sid) },
    });
  }

  if (path === "/api/auth/logout") {
    if (!rateLimit(`logout:${getIp(request)}`, 30, 60000)) return json({ error: "too_many_requests" }, 429);
    const sid = readCookie(request);
    if (sid && db) {
      try {
        await db.prepare("DELETE FROM sessions WHERE id = ?").bind(sid).run();
      } catch {
        /* the cookie is cleared regardless */
      }
    }
    // Contract response_schema {signed_in: boolean} — the body answers it even
    // signed out, and the cleared cookie makes the route idempotent.
    return json({ signed_in: false }, 200, { "set-cookie": clearedSessionCookie() });
  }

  return json({ error: "not_found" }, 404);
}
