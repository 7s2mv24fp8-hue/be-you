/**
 * BeYou Studio — Service Worker (Network-first for app assets)
 */

const CACHE_NAME = 'beyou-studio-v20261226e';
const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.json',
  '/css/studio.css?v=20261226e',
  '/src/main.js?v=20261226e',
  '/src/state.js',
  '/src/audio/instruments.js',
  '/src/audio/fx-presets.js',
  '/src/audio/engine.js',
  '/src/audio/exporter.js',
  '/src/ai/client.js',
  '/src/ai/max-knowledge.js',
  '/src/ui/floating-windows.js',
  '/src/ui/fx-rack.js',
  '/src/ui/sound-pads.js',
  '/src/ui/max-floating.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL).catch(() => null))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== location.origin || url.pathname.startsWith('/api/')) return;

  // Network-first strategy so code edits take effect immediately without stale cache issues.
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
