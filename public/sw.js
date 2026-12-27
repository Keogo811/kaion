// Garde l'application elle-même sur l'appareil pour qu'elle s'ouvre sans internet.
// Les musiques sont rangées ailleurs (IndexedDB) : ce fichier n'y touche pas.
const CACHE = 'kaion-app-1';
const FIXED = ['/polices/fell.woff', '/polices/fell-italique.woff', '/polices/gelasio.woff', '/polices/gelasio-italique.woff', '/manifest.webmanifest', '/icone-192.png', '/icone-512.png', '/favicon.svg'];

async function fresh(res) {
  const cache = await caches.open(CACHE);
  const html = await res.clone().text();
  const files = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
  const known = await Promise.all(files.map((f) => cache.match(f)));
  await cache.addAll(files.filter((_, i) => !known[i]));
  await cache.put('/', res);
  // Les fichiers des versions précédentes ne servent plus.
  for (const req of await cache.keys()) {
    const { pathname } = new URL(req.url);
    if (pathname.startsWith('/assets/') && !files.includes(pathname)) await cache.delete(req);
  }
}

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await cache.addAll(FIXED);
  await fresh(await fetch('/', { cache: 'no-cache' }));
  await self.skipWaiting();
})()));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith('kaion-app') && name !== CACHE) await caches.delete(name);
  await self.clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (e.request.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const res = await fetch(e.request);
        if (res.ok && url.pathname === '/') e.waitUntil(fresh(res.clone()).catch(() => {}));
        return res;
      } catch { return (await caches.match('/')) || Response.error(); }
    })());
  } else if (url.pathname.startsWith('/assets/') || FIXED.includes(url.pathname)) {
    e.respondWith(caches.match(e.request, { ignoreVary: true }).then((hit) => hit || fetch(e.request)));
  }
});
