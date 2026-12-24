// Hält die App selbst offline bereit. Netz geht immer vor, der Speicher ist nur der Ersatz.
const LAGER = 'cavepick-020';
const DATEIEN = ['./', 'index.html', 'manifest.webmanifest', 'THIRD-PARTY-NOTICES.txt',
  'css/geruest.css', 'css/app.css',
  'js/marke.js', 'js/geruest.js', 'js/store.js', 'js/i18n.js', 'js/hintergrund.js', 'js/splash.js', 'js/runde.js', 'js/audio.js', 'js/zeichnen.js',
  'js/beruehrung.js', 'js/menue.js', 'js/app.js', 'lang/de.js', 'lang/en.js',
  'img/icon-192.png', 'img/icon-512.png', 'img/icon-maskable-512.png',
  'img/hg/tisch.jpg', 'img/hg/karte.jpg', 'img/hg/landschaft.jpg',
  'img/hg/pastell.jpg', 'img/hg/aquarell.jpg', 'img/hg/wiese.jpg', 'img/hg/nacht.jpg', 'img/hg/holzschnitt.jpg',
  'img/apps/cirrus.png', 'img/apps/nimbus.png', 'img/apps/caveplanner.png', 'img/apps/cavecast.png', 'img/apps/cavepick.png'];

self.addEventListener('install', e => {
  self.skipWaiting();
  // 'reload': beim Update nie alte Dateien aus dem Browser-Zwischenspeicher übernehmen.
  e.waitUntil(caches.open(LAGER).then(c => c.addAll(DATEIEN.map(d => new Request(d, { cache: 'reload' })))));
});
// Nur eigene alte Speicher löschen: auf derselben Adresse liegen auch andere Apps.
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(namen => Promise.all(namen.filter(n => n.startsWith('cavepick-') && n !== LAGER).map(n => caches.delete(n))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' })
    .then(antwort => {
      if (antwort.status === 200) {
        const kopie = antwort.clone();
        caches.open(LAGER).then(c => c.put(url.pathname, kopie));
      }
      return antwort;
    })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
