// Genera sw.js con la lista de archivos y una versión según su contenido.
// Correr "npm run sw" después de cada cambio; las pruebas avisan si falta.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const dirs = ['css', 'js', 'icons', 'fonts'];
export const files = () => ['index.html', 'manifest.webmanifest', ...dirs.flatMap(d => (existsSync(new URL(d, root)) ? readdirSync(new URL(d, root)).sort().map(f => `${d}/${f}`) : []))];

export function build() {
  const h = createHash('sha256');
  for (const f of files()) {
    const b = readFileSync(new URL(f, root));
    h.update(f).update(/\.(png|woff2)$/.test(f) ? b : b.toString('utf8').replace(/\r/g, ''));
  }
  return `// Archivo generado por tools/sw.js. No editar a mano.
const V = 'finanzas-${h.digest('hex').slice(0, 12)}';
const FILES = ${JSON.stringify(['./', ...files()])};

self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(k => Promise.all(k.filter(x => x.startsWith('finanzas-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(caches.open(V).then(c => c.match(r.mode === 'navigate' ? './' : r, { ignoreSearch: true })).then(x => x || fetch(r)));
});
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) { writeFileSync(new URL('sw.js', root), build()); console.log('sw.js listo:', files().length, 'archivos'); }
