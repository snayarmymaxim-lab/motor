// Отдаёт редактор из памяти устройства и тихо скачивает свежую версию. Она откроется при следующем запуске.
const NAME = 'montage-3', FILES = ['./', 'index.html', 'style.css', 'app.js', 'model.js', 'media.js', 'audio.js', 'sound.js', 'render.js', 'export.js', 'lib/mediabunny.min.mjs', 'lib/mediabunny-aac-encoder.min.mjs', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png',
  '../rubik-cyrillic-500-normal.woff2', '../rubik-cyrillic-700-normal.woff2', '../rubik-cyrillic-900-normal.woff2', '../rubik-latin-500-normal.woff2', '../rubik-latin-700-normal.woff2', '../rubik-latin-900-normal.woff2'];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(NAME).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('montage-') && n !== NAME).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const fresh = caches.open(NAME).then(async (c) => { const r = await fetch(e.request, { cache: 'no-cache' }); if (r.ok) await c.put(e.request, r.clone()); return r; });
  e.waitUntil(fresh.catch(() => {}));
  e.respondWith(caches.open(NAME).then((c) => c.match(e.request, { ignoreSearch: true })).then((r) => r || fresh));
});
