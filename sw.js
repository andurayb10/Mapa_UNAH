/* Transporte UNAH · service worker: guarda la app para usarla sin internet */
importScripts('assets/js/data.js');
const VERSION = (self.DATA && self.DATA.version) || 'dev';
const STATIC = 'pum-static-' + VERSION, TILES = 'pum-tiles-v1', MAX_TILES = 700;
const PRECACHE = [
  './', 'index.html', 'manifest.json',
  'assets/css/app.css', 'assets/js/data.js', 'assets/js/core.js', 'assets/js/map.js', 'assets/js/boot.js',
  'assets/lib/maplibre-gl-csp.js', 'assets/lib/maplibre-gl-csp-worker.js', 'assets/lib/maplibre-gl.css',
  'assets/fonts/inter-400.woff2', 'assets/fonts/inter-600.woff2', 'assets/fonts/inter-700.woff2', 'assets/fonts/inter-800.woff2', 'assets/fonts/inter-900.woff2',
  'assets/glyphs/NotoSans-Regular/0-255.pbf', 'assets/glyphs/NotoSans-Bold/0-255.pbf',
  'assets/icons/icon-192.png', 'assets/icons/icon-512.png', 'assets/icons/maskable-512.png', 'assets/icons/apple-touch-icon.png', 'assets/icons/favicon-48.png', 'assets/icons/favicon.svg',
  'assets/img/qr-app.svg', 'assets/img/rutas.jpg', 'assets/img/cobertura.jpg', 'assets/img/colonias_ruta15.jpg', 'assets/img/movilidad_territorio.jpg',
  'app-data/base.json', 'app-data/servidas.json', 'app-data/rutas.json', 'app-data/paradas.json', 'app-data/isocronas.json'
];
self.addEventListener('install', e => {
  // 'reload' evita copias viejas de la caché HTTP: cada versión guarda archivos realmente nuevos
  e.waitUntil(caches.open(STATIC).then(c => Promise.all(PRECACHE.map(async u => {
    const res = await fetch(new Request(u, { cache: 'reload' }));
    if (!res.ok) throw new Error('No se pudo guardar ' + u);
    await c.put(u, res);
  }))));
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('pum-static-') && k !== STATIC) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('message', e => { if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting(); });

async function trim(cache, max) { const keys = await cache.keys(); if (keys.length > max) for (const k of keys.slice(0, keys.length - max)) await cache.delete(k); }

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    if (req.mode === 'navigate') {               // la app es una sola página: siempre desde la copia guardada
      const scope = new URL(self.registration.scope).pathname;
      if (url.pathname === scope || url.pathname === scope + 'index.html') {
        e.respondWith(
          caches.match('./index.html', { ignoreSearch: true })
            .then(r => r || caches.match('./', { ignoreSearch: true }))
            .then(r => r || fetch(req))
        );
        return;
      }
      return;                                    // otras páginas del sitio (mapa.html) pasan directo a la red
    }
    const rel = url.pathname.slice(new URL(self.registration.scope).pathname.length);
    if (rel.startsWith('assets/') || rel.startsWith('app-data/') || rel === 'manifest.json' || rel === 'sw.js')
      e.respondWith(caches.match(req, { ignoreSearch: true }).then(r => r || fetch(req)));
    return;
  }
  if (url.hostname === 'tiles.openfreemap.org') {   // mapa de calles: lo que se vea queda guardado
    e.respondWith((async () => {
      const cache = await caches.open(TILES); const hit = await cache.match(req); if (hit) return hit;
      try { const res = await fetch(req); if (res && res.ok) { cache.put(req, res.clone()); trim(cache, MAX_TILES); } return res; }
      catch (err) { return new Response('', { status: 503, statusText: 'offline' }); }
    })());
  }
});
