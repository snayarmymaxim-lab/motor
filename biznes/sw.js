// Отдаёт программу из памяти устройства и тихо скачивает свежую версию. Она откроется при следующем запуске.
// ИИ лежит в отдельной памяти и скачивается один раз. Если меняются файлы в ai/, поднимите номер здесь и AICACHE в index.html.
const NAME = 'biznes-4', AI = 'biznes-ai-1', FILES = ['./', 'index.html', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(NAME).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('biznes-') && n !== NAME && n !== AI).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url); if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.includes('/ai/')) { e.respondWith(caches.open(AI).then((c) => c.match(e.request, { ignoreSearch: true })).then((r) => r || fetch(e.request))); return; }
  const fresh = caches.open(NAME).then(async (c) => { const r = await fetch(e.request, { cache: 'no-cache' }); if (r.ok) await c.put(e.request, r.clone()); return r; });
  e.waitUntil(fresh.catch(() => {}));
  e.respondWith(caches.open(NAME).then((c) => c.match(e.request, { ignoreSearch: true })).then((r) => r || fresh));
});
