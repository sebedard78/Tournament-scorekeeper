/*
 * Ringer's offline shell.
 *
 * Scores are never cached. Every eShoe call is a live request, and a cached
 * answer would put an old score on the board — so /eshoe-api and /eshoe-web are
 * left entirely alone. What is cached is the app itself: the HTML and the
 * hashed JS and CSS behind it, so the shell still opens when the venue's Wi-Fi
 * drops and the board can say it is reconnecting.
 *
 * Pages are network first, so a new build is picked up as soon as there is a
 * network and the cache is only the fallback. That also keeps a deployed fix
 * from being pinned behind an old cache.
 */
const VERSION = "ringer-v2";
const SHELL = ["/", "/index.html", "/manifest.webmanifest"];
const NEVER = ["/eshoe-api", "/eshoe-web", "/api/"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(VERSION);
      // One page failing must not stop the app installing.
      await Promise.all(SHELL.map((url) => cache.add(url).catch(() => {})));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((name) => name !== VERSION).map((name) => caches.delete(name)));
      await self.clients.claim();
    })(),
  );
});

/** Hashed build output never changes, so the cache is the first answer. */
async function cachedFirst(request) {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok && response.type === "basic") {
    await cache.put(request, response.clone());
  }
  return response;
}

/**
 * Icons and the manifest keep their file names from build to build, so they
 * are asked for fresh and the cache is only kept for offline — otherwise a
 * replaced logo would never appear in a browser that had already loaded the
 * old one.
 */
async function freshFirst(request) {
  const cache = await caches.open(VERSION);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  } catch {
    return (await cache.match(request)) ?? Response.error();
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (NEVER.some((prefix) => url.pathname.startsWith(prefix))) return;

  // Any screen of the app: fresh when there is a network, the shell otherwise.
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);
          const cache = await caches.open(VERSION);
          if (response.ok) await cache.put("/index.html", response.clone());
          return response;
        } catch {
          const cache = await caches.open(VERSION);
          return (await cache.match("/index.html")) ?? Response.error();
        }
      })(),
    );
    return;
  }

  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(cachedFirst(request));
    return;
  }

  if (/\.(png|svg|webmanifest|ico)$/.test(url.pathname)) {
    event.respondWith(freshFirst(request));
  }
});
