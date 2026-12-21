// The site's API router: every /api/* request the Worker receives lands here
// before the static assets. Each module owns its routes; this file gives the
// answers the contract's security floor and preview-noindex rules require.
import { handleAuth } from "./auth.mjs";
import { handlePay } from "./pay.mjs";
import { handleContact } from "./contact.mjs";
import { handleEvents } from "./events.mjs";
import { json } from "./util.mjs";

export async function handleApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  try {
    let response;
    if (path === "/api/_site/contact") response = await handleContact(request, env);
    else if (path === "/api/_site/events") response = await handleEvents(request, env);
    else if (path.startsWith("/api/auth/")) response = await handleAuth(request, env, url, path);
    else if (path.startsWith("/api/pay/")) response = await handlePay(request, env, url, path);
    else response = json({ error: "not_found" }, 404);
    response.headers.set("X-Content-Type-Options", "nosniff");
    response.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
    response.headers.set(
      "Content-Security-Policy",
      "base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'"
    );
    if (env.SHIPSITE_ENVIRONMENT !== "production") response.headers.set("X-Robots-Tag", "noindex, nofollow");
    return response;
  } catch (error) {
    console.error("api_error", path, error);
    return json({ error: "server_error" }, 500);
  }
}
