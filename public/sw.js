// Service worker: makes the site installable and loads fast.
// Game traffic (Socket.IO) is never cached.
const CACHE = "gamezone-v10";
const SHELL = ["/", "/offline.html", "/icons/icon-192.png"];

self.addEventListener("install", e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key !== CACHE).map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const req = e.request;
  const url = new URL(req.url);

  if (
    req.method !== "GET" ||
    url.pathname.startsWith("/socket.io") ||
    url.pathname.startsWith("/admin") ||
    url.origin !== location.origin
  ) return;

  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then(response => {
          const copy = response.clone();
          caches.open(CACHE).then(cache => cache.put(req, copy));
          return response;
        })
        .catch(() =>
          caches.match(req).then(response =>
            response || caches.match("/offline.html")
          )
        )
    );
    return;
  }

  e.respondWith(
    caches.match(req).then(hit => {
      const network = fetch(req)
        .then(response => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then(cache => cache.put(req, copy));
          }
          return response;
        })
        .catch(() => hit);

      return hit || network;
    })
  );
});