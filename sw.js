/* Modo offline: guarda a app no aparelho. Mudar a versão a cada atualização dos ficheiros. */
const V = 'erp-v8';
const FICHEIROS = ['./', 'index.html', 'css/app.css', 'js/config.js', 'js/dados.js', 'js/audio.js', 'js/app.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'fonts/jakarta.woff2', 'js/vendor/qrcode.js', 'analise/analise.py'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(FICHEIROS))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // Rede primeiro (para receber atualizações), cache se não houver ligação.
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(V).then(k => k.put(e.request, c)); return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
});
