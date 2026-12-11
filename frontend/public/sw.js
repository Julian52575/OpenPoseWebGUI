// Keeps the app working offline: every same-origin GET is cached on first use.
// Pages are network-first so a new deploy shows up; assets have hashed names, so cache-first is safe.
const CACHE = "openpose-web-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  const network = fetch(req).then((res) => {
    if (res.ok) {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy));
    }
    return res;
  });
  if (req.mode === "navigate") {
    event.respondWith(network.catch(() => caches.match(req).then((r) => r || caches.match("./"))));
  } else {
    event.respondWith(caches.match(req).then((r) => r || network));
  }
});
