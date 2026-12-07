// Offline cache: network-first for the page, cache-first for assets and data.
// Bump CACHE on every release: old caches are deleted when the new worker activates.
const CACHE = 'goldenhorn-v4';
self.addEventListener('install', e => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const isPage = req.mode === 'navigate' || req.url.endsWith('/') || req.url.endsWith('.html') || req.url.endsWith('sw.js');
  e.respondWith(caches.open(CACHE).then(cache => {
    if (isPage) return fetch(req).then(r => { cache.put(req, r.clone()); return r; }).catch(() => cache.match(req));
    return cache.match(req).then(hit => hit || fetch(req).then(r => { if (r.ok) cache.put(req, r.clone()); return r; }));
  }));
});
