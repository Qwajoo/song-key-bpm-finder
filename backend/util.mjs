// Shared helpers for the site's Worker API routes (.shipsite/plan/backend-contract.md).
// The Worker is the site's own: every /api route answers JSON per the backend
// contract, with the same security floor the static pages get.

/** JSON response with the API's content type. */
export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...headers },
  });
}

/** The visitor's IP as the platform reports it. */
export function getIp(request) {
  const forwarded = request.headers.get("x-forwarded-for");
  return (
    request.headers.get("cf-connecting-ip") ||
    (forwarded ? forwarded.split(",")[0].trim() : null) ||
    "0.0.0.0"
  );
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** IP addresses are stored only as a per-project salted hash (backend contract). */
export async function ipHash(request, env) {
  const salt = env.SHIPSITE_PROJECT_ID || "song-key-bpm-finder";
  return sha256Hex(`${getIp(request)}:${salt}`);
}

/** Random id with a lowercase prefix, e.g. evt_0f3a… (16 hex characters). */
export function newId(prefix) {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${prefix}${hex}`;
}

export const nowIso = () => new Date().toISOString();

/** Fixed-window rate limit, per isolate. Returns false once the caller is over. */
const buckets = new Map();
export function rateLimit(key, max, windowMs) {
  const now = Date.now();
  let bucket = buckets.get(key);
  if (!bucket || now - bucket.start > windowMs) {
    bucket = { start: now, count: 0 };
    buckets.set(key, bucket);
    if (buckets.size > 8000) {
      for (const [k, v] of buckets) if (now - v.start > windowMs) buckets.delete(k);
    }
  }
  bucket.count += 1;
  return bucket.count <= max;
}

/** Crawlers get 403 from checkout before any session is made (backend contract). */
export function isCrawler(request) {
  const ua = (request.headers.get("user-agent") || "").toLowerCase();
  if (!ua.trim()) return true;
  return (
    ua.includes("bot") ||
    ua.includes("crawl") ||
    ua.includes("spider") ||
    ua.includes("curl/") ||
    ua.includes("wget") ||
    ua.includes("python-requests") ||
    ua.includes("axios/") ||
    ua.includes("libwww")
  );
}

/** Reads a JSON body, or null when it is missing/unparsable/too large. */
export async function readJson(request, maxBytes = 64000) {
  const raw = await request.text();
  if (!raw.length || raw.length > maxBytes) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

/** Email shape the contact route accepts (optional field, ≤200 characters). */
export function validEmail(value) {
  return typeof value === "string" && value.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}

const SESSION_COOKIE = "kb_session";
export function readCookie(request, name = SESSION_COOKIE) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(/;\s*/)) {
    const eq = part.indexOf("=");
    if (eq > 0 && part.slice(0, eq) === name) return decodeURIComponent(part.slice(eq + 1));
  }
  return null;
}

export function sessionCookie(id) {
  return `${SESSION_COOKIE}=${id}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${30 * 24 * 3600}`;
}

export function clearedSessionCookie() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}
