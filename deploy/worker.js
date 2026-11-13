/**
 * Hosts the scorekeeper and stands in for the Vite dev proxy.
 *
 * The browser cannot call eShoe directly — it sends no CORS headers — so the
 * app fetches `/eshoe-api/...` and `/eshoe-web/...` on its own origin and this
 * Worker forwards those two prefixes upstream. Everything else is the built
 * app, served from the ASSETS binding (with SPA fallback for routes).
 */

const API_UPSTREAM = "https://nhpa-eshoe.com/api/";
const WEB_UPSTREAM = "https://www.nhpa-eshoe.com/";

async function forward(request, target) {
  const headers = new Headers(request.headers);
  headers.delete("host");

  const init = { method: request.method, headers, redirect: "follow" };
  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = await request.arrayBuffer();
  }

  return fetch(target, init);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/eshoe-api/")) {
      return forward(
        request,
        API_UPSTREAM + url.pathname.slice("/eshoe-api/".length) + url.search,
      );
    }

    if (url.pathname.startsWith("/eshoe-web/")) {
      return forward(
        request,
        WEB_UPSTREAM + url.pathname.slice("/eshoe-web/".length) + url.search,
      );
    }

    const response = await env.ASSETS.fetch(request);

    // The app shell is one small HTML file that names the current build, so it
    // must never sit in a cache: a stale copy pins an old build behind it.
    const type = response.headers.get("content-type") ?? "";
    if (!type.includes("text/html")) return response;

    const headers = new Headers(response.headers);
    headers.set("cache-control", "no-cache");
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  },
};
