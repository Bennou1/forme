// Hors ligne : l'appli s'ouvre toujours, même sans réseau.
// - pages (index.html) : réseau d'abord, pour avoir tout de suite la dernière version ; cache si pas de réseau ;
// - fichiers versionnés (assets/) : cache d'abord (ils ne changent jamais) ;
// - le reste (aliments, images) : cache, mis à jour en arrière-plan.
const CACHE = 'forme-v3';
self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './manifest.webmanifest', './aliments/ciqual.json', './aliments/fastfood.json']).catch(() => {})));
});
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((cles) => Promise.all(cles.filter((c) => c !== CACHE).map((c) => caches.delete(c)))).then(() => self.clients.claim()),
));
const garder = (c, req, r) => { if (r.status === 200) c.put(req, r.clone()).catch(() => {}); return r; };
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/perso') || url.pathname.includes('/d/') || req.headers.has('range')) return;
  e.respondWith(caches.open(CACHE).then(async (c) => {
    if (req.mode === 'navigate') {
      try { return garder(c, new Request('./'), await fetch(req)); }
      catch { return (await c.match('./')) ?? Response.error(); }
    }
    const enCache = await c.match(req);
    if (url.pathname.includes('/assets/')) return enCache ?? garder(c, req, await fetch(req));
    const reseau = fetch(req).then((r) => garder(c, req, r)).catch(() => enCache ?? Response.error());
    if (enCache) { e.waitUntil(reseau.catch(() => {})); return enCache; }
    return reseau;
  }));
});
