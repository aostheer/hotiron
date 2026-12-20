// Service Worker: speichert die App komplett auf dem Gerät, damit sie ohne Empfang startet.
// Bei jeder neuen Version VERSION erhöhen, dann lädt das iPhone die neuen Dateien.
const VERSION = 'hotiron-v1';
const FILES = [
  './', './index.html', './style.css', './app.js', './manifest.webmanifest',
  './vendor/react.js', './vendor/react-dom.js', './vendor/htm.js',
  './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Erst aus dem Speicher, nur wenn dort nichts liegt aus dem Netz
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request).catch(() => caches.match('./index.html')))
  );
});
