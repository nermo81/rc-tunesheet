// Gjør at appen kan åpnes uten nett. Med nett hentes alltid nyeste versjon først.
const CACHE = "rc-tunesheet";
const FILES = ["./", "app.js", "oppsett.js", "innhold.js", "temaer.js", "tunesheet.js", "stil.css", "app.webmanifest", "ikon-192.png", "ikon-512.png", "ikon-apple.png", "eksempel.xlsx",
  "hjelp-meny.png", "hjelp-setups.png", "hjelp-liste.png", "hjelp-merking.png"];

self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(e.request, { cache: "no-cache" });
      if (response.ok) await cache.put(e.request, response.clone());
      return response;
    } catch (error) {
      const saved = await cache.match(e.request, { ignoreSearch: true });
      if (saved) return saved;
      throw error;
    }
  })());
});
