// Archivo generado por tools/sw.js. No editar a mano.
const V = 'finanzas-dc049e60c58e';
const FILES = ["./","index.html","manifest.webmanifest","css/app.css","css/guilloche.svg","js/alcanza.js","js/app.js","js/backup.js","js/calc.js","js/calendar.js","js/cierre.js","js/deudas.js","js/ingresos.js","js/limites.js","js/metas.js","js/store.js","js/ui.js","icons/icon-192.png","icons/icon-512.png","icons/maskable-512.png"];

self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(k => Promise.all(k.filter(x => x.startsWith('finanzas-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(caches.open(V).then(c => c.match(r.mode === 'navigate' ? './' : r, { ignoreSearch: true })).then(x => x || fetch(r)));
});
