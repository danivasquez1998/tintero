// Copia completa de la app en el dispositivo. La versión cambia sola en cada montaje.
const V = 'tintero-f07070bab5', ARCHIVOS = ["archivo.js", "estilo.css", "herramientas.js", "icono-180.png", "icono-192.png", "icono-512.png", "index.html", "instalar.js", "interfaz.js", "letra-ext.woff2", "letra.woff2", "manifest.json", "motor.js", "muestra.js", "nube.js", "pinceles.js", "trazo.js"];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(ARCHIVOS.map(a => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('tintero-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(V).then(async c => await c.match(e.request.mode === 'navigate' ? 'index.html' : e.request, { ignoreSearch: true }) || fetch(e.request)));
});
