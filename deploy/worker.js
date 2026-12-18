/**
 * Hosts the scorekeeper and stands in for the Vite dev proxy.
 *
 * The browser cannot call eShoe directly — it sends no CORS headers — so the
 * app fetches `/eshoe-api/...` and `/eshoe-web/...` on its own origin and this
 * Worker forwards those two prefixes upstream. Everything else is the built
 * app, served from the ASSETS binding (with SPA fallback for routes).
 *
 * Approving a game also sends a short "refresh" ping to the event's realtime
 * room and to Tournament Desk, which shows the leaderboard. The desk's
 * leaderboard asks for its realtime ticket through a signed-in Freebuff
 * session.
 */

import { createFreebuffAuth, isSameOriginRequest } from "@freebuff/auth";
import { createRealtimeTicket, publishRealtime } from "../freebuff-realtime/server.js";

const API_UPSTREAM = "https://nhpa-eshoe.com/api/";
const WEB_UPSTREAM = "https://www.nhpa-eshoe.com/";
const ROOM_PATTERN = /^ringer:event:\d+$/;

// Tournament Desk that shows the leaderboard for each Ringer address.
const DESK_ORIGINS = {
  "https://eshoe-scoring-app.freebuff.page":
    "https://nhpa-tournament-desk-xm8tg3.freebuff.site",
  "https://site-7a5b3cbebd2647c1a77c8014e035e4a9.freebuff.page":
    "https://nhpa-tournament-desk-xm8tg3-preview.freebuff.site",
};

function deskOriginFor(env) {
  if (env.DESK_ORIGIN) return env.DESK_ORIGIN;
  return (env.APP_ORIGIN && DESK_ORIGINS[env.APP_ORIGIN]) || "";
}

/** Tell Tournament Desk to refresh its leaderboard. A miss is not a failure. */
async function pingDesk(env, eventId) {
  const origin = deskOriginFor(env);
  if (!origin) return;
  try {
    await fetch(origin + "/api/realtime/ping", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ eventId }),
      signal: AbortSignal.timeout(4000),
    });
  } catch {
    // The approve succeeded in eShoe; a missed ping is not a failure.
  }
}

let authInstance;
let wrapped;

function authFor(env) {
  if (!env.FREEBUFF_CLIENT_ID || !env.APP_ORIGIN) return null;
  authInstance ??= createFreebuffAuth({
    clientId: env.FREEBUFF_CLIENT_ID,
    issuer: env.FREEBUFF_ISSUER,
    baseUrl: env.APP_ORIGIN,
  });
  return authInstance;
}

async function forward(request, target, strip = []) {
  const headers = new Headers(request.headers);
  headers.delete("host");
  for (const name of strip) headers.delete(name);

  const init = { method: request.method, headers, redirect: "follow" };
  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = await request.arrayBuffer();
  }

  return fetch(target, init);
}

async function handle(request, env, auth) {
  const url = new URL(request.url);

  // One-use realtime ticket for the leaderboard. Any signed-in Freebuff user
  // may follow an event room: rooms carry only a refresh signal, never scores,
  // and standings are public on eShoe.
  if (url.pathname === "/api/realtime/ticket") {
    if (request.method !== "POST") return new Response(null, { status: 405 });
    if (!auth) {
      return Response.json({ error: "Realtime is not configured" }, { status: 503 });
    }
    if (!isSameOriginRequest(request, env.APP_ORIGIN)) {
      return new Response(null, { status: 403 });
    }

    const user = await auth.getUser(request);
    if (!user) {
      return Response.json(
        { error: "Sign in required" },
        { status: 401, headers: { "Cache-Control": "private, no-store" } },
      );
    }

    let body = null;
    try {
      body = await request.json();
    } catch {
      body = null;
    }
    const room = body && typeof body.room === "string" ? body.room : "";
    if (!ROOM_PATTERN.test(room)) {
      return Response.json({ error: "Invalid room" }, { status: 400 });
    }

    try {
      const ticket = await createRealtimeTicket(env, {
        room,
        userId: user.sub,
        origin: env.APP_ORIGIN,
        publish: false,
        presence: false,
      });
      return Response.json(ticket, {
        headers: { "Cache-Control": "private, no-store" },
      });
    } catch {
      return Response.json({ error: "Realtime unavailable" }, { status: 503 });
    }
  }

  if (url.pathname.startsWith("/eshoe-api/")) {
    const upstream =
      API_UPSTREAM + url.pathname.slice("/eshoe-api/".length) + url.search;

    if (url.pathname === "/eshoe-api/GameApprove/" || url.pathname === "/eshoe-api/GameApprove") {
      const eventId = (request.headers.get("x-ringer-event") ?? "").trim();
      const response = await forward(request, upstream, ["x-ringer-event"]);

      if (response.ok && /^\d+$/.test(eventId)) {
        try {
          if (env.REALTIME) {
            await publishRealtime(env, {
              room: `ringer:event:${eventId}`,
              event: "refresh",
              data: { at: Date.now() },
            });
          }
        } catch {
          // The approve succeeded in eShoe; a missed ping is not a failure.
        }
        await pingDesk(env, eventId);
      }
      return response;
    }

    return forward(request, upstream);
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
}

function app(env) {
  const auth = authFor(env);
  if (!auth) return (request) => handle(request, env, null);
  wrapped ??= auth.wrap((request) => handle(request, env, auth));
  return wrapped;
}

export default {
  fetch(request, env) {
    return app(env)(request, env);
  },
};
