// Version und Dateiliste setzt tools/stamp.mjs
const VERSION = '36150ab8b6';
const FILES = ["./","manifest.webmanifest","css/app.css","fonts/gabarito.woff2","fonts/instrument-sans.woff2","icons/icon-180.png","icons/icon-192.png","icons/icon-512.png","icons/icon.svg","js/app.js","js/calc.js","js/db.js","js/food.js","js/foods.js","js/gemini.js","js/net.js","js/off.js","js/photo.js","js/profile.js","js/scanner.js","js/seeds.js","js/stats.js","js/store.js","js/ui.js","vendor/zxing-reader.js","vendor/zxing_reader.wasm"];
const CACHE = `kernig-${VERSION}`;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('message', (e) => { if (e.data === 'activate') self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('kernig-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = e.request.mode === 'navigate' ? await cache.match('./') : await cache.match(e.request, { ignoreSearch: true });
    return hit || fetch(e.request);
  })());
});
