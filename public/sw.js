// Mode hors ligne : l'appli (HTML, JS, CSS, images) est servie depuis le cache, mise à jour en arrière-plan.
const CACHE = 'forme-v2';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((cles) => Promise.all(cles.filter((c) => c !== CACHE).map((c) => caches.delete(c)))).then(() => self.clients.claim()),
));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/perso/') || e.request.headers.has('range')) return;
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const enCache = await c.match(e.request);
    const reseau = fetch(e.request)
      .then((r) => { if (r.status === 200) c.put(e.request, r.clone()).catch(() => {}); return r; })
      .catch(() => enCache ?? Response.error());
    if (enCache) { e.waitUntil(reseau.catch(() => {})); return enCache; }
    return reseau;
  }));
});
