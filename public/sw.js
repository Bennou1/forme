// Hors ligne : l'appli s'ouvre toujours, même sans réseau.
// - pages (index.html) : réseau d'abord, pour avoir tout de suite la dernière version ; cache si pas de réseau ;
// - fichiers versionnés (assets/) : cache d'abord (ils ne changent jamais) ;
// - le reste (aliments, images) : cache, mis à jour en arrière-plan ;
// - images des exercices et recettes (autres sites) : cache à part, gardé d'une version à l'autre.
const CACHE = 'forme-dev';
const FICHIERS = [];
const CACHE_IMAGES = 'forme-images';
const SITES_IMAGES = ['raw.githubusercontent.com', 'images.unsplash.com'];
self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS)));
});
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((cles) => Promise.all(cles.filter((c) => c !== CACHE && c !== CACHE_IMAGES).map((c) => caches.delete(c)))).then(() => self.clients.claim()),
));
const garder = (c, req, r) => { if (r.status === 200) c.put(req, r.clone()).catch(() => {}); return r; };
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method === 'GET' && req.destination === 'image' && SITES_IMAGES.includes(url.hostname)) {
    e.respondWith(caches.open(CACHE_IMAGES).then(async (c) => (await c.match(req.url, { ignoreVary: true }))
      ?? fetch(req.url, { mode: 'cors', credentials: 'omit' }).then((r) => garder(c, req.url, r)).catch(() => fetch(req))));
    return;
  }
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/perso') || url.pathname.includes('/d/') || req.headers.has('range')) return;
  e.respondWith(caches.open(CACHE).then(async (c) => {
    if (req.mode === 'navigate') {
      try { return garder(c, new Request('./'), await fetch(req)); }
      catch { return (await c.match('./', { ignoreVary: true })) ?? Response.error(); }
    }
    const enCache = await c.match(req, { ignoreVary: true });
    if (url.pathname.includes('/assets/')) return enCache ?? garder(c, req, await fetch(req));
    const reseau = fetch(req).then((r) => garder(c, req, r)).catch(() => enCache ?? Response.error());
    if (enCache) { e.waitUntil(reseau.catch(() => {})); return enCache; }
    return reseau;
  }));
});
