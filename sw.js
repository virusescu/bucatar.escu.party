const CACHE_NAME = 'bucatar-v16';

const APP_SHELL = [
  '/',
  '/index.html',
  '/css/tokens.css',
  '/css/styles.css',
  '/js/app.js',
  '/js/format.js',
  '/js/i18n.js',
  '/js/timers.js',
  '/icons/icon.svg',
  '/manifest.webmanifest',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Stale-while-revalidate for fast offline-first kitchen browsing
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request);
      const networkPromise = fetch(request)
        .then((response) => {
          if (response && response.ok) {
            cache.put(request, response.clone());
          }
          return response;
        })
        .catch(async () => {
          if (cached) return cached;
          if (request.mode === 'navigate') {
            return (await cache.match('/index.html')) || (await cache.match('/'));
          }
          return undefined;
        });

      return cached || networkPromise;
    })
  );
});
