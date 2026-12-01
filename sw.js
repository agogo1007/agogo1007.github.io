const STATIC_CACHE = 'adhkar-static-v25';
const API_CACHE = 'adhkar-api-v1';
const STATIC_ASSETS = ['./', 'index.html', 'style.css', 'app.js', 'data.js', 'quran.js', 'ruqyah.js', 'hikam.js', 'stats.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'fonts/amiri-quran.woff2'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(STATIC_CACHE).then((c) => Promise.all(STATIC_ASSETS.map((u) => fetch(new Request(u, { cache: 'reload' })).then((r) => { if (!r.ok) throw new Error(u); return c.put(u, r); })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== STATIC_CACHE && k !== API_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.hostname === 'api.alquran.cloud' || url.hostname === 'api.aladhan.com') {
    e.respondWith(
      caches.open(API_CACHE).then(async (cache) => {
        const hit = await cache.match(e.request);
        if (hit) return hit;
        const res = await fetch(e.request);
        if (res.ok) cache.put(e.request, res.clone());
        return res;
      })
    );
    return;
  }
  if (url.origin === self.location.origin) {
    e.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const hit = await cache.match(e.request);
        if (hit) return hit;
        try {
          const res = await fetch(e.request);
          if (res.ok) cache.put(e.request, res.clone());
          return res;
        } catch {
          return (await cache.match('index.html')) || Response.error();
        }
      })
    );
  }
});
