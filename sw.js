const CACHE_NAME = 'learngre-v7';
const FONT_CACHE_NAME = 'learngre-fonts';

// Static application assets to pre-cache on install.
// Note: data/question_templates.jsonl (~8.26 MB) is cached at runtime by Strategy 2
// so SW install/update does not compete with initial page data loading.
const PRECACHE_ASSETS = [
  './',
  './index.html',
  './scripts/config.json',
  './css/base.css',
  './css/layout.css',
  './css/components.css',
  './css/responsive.css',
  './js/config.js',
  './js/app.js',
  './js/storage.js',
  './js/srs.js',
  './js/session.js',
  './js/distractor.js',
  './js/ui.js',
  './data/vocab.jsonl'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      // Use cache: 'reload' to bypass HTTP disk cache and guarantee fresh fetch from server
      const requests = PRECACHE_ASSETS.map((url) => new Request(url, { cache: 'reload' }));
      return cache.addAll(requests);
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  const allowedCaches = [CACHE_NAME, FONT_CACHE_NAME];
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((name) => {
          if (!allowedCaches.includes(name)) {
            console.log('Clearing outdated Service Worker cache:', name);
            return caches.delete(name);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

function cacheResponseInBackground(event, request, response) {
  const responseToCache = response.clone();
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.put(request, responseToCache))
      .catch((err) => {
        console.warn('Service Worker cache write failed:', err);
      })
  );
}

self.addEventListener('fetch', (event) => {
  const requestUrl = new URL(event.request.url);

  // Only handle same-origin or GET requests
  if (event.request.method !== 'GET') {
    return;
  }

  // Handle Google Fonts (cache-first runtime caching)
  if (requestUrl.hostname.includes('fonts.googleapis.com') || requestUrl.hostname.includes('fonts.gstatic.com')) {
    event.respondWith(
      caches.open(FONT_CACHE_NAME).then(async (cache) => {
        const cachedResponse = await cache.match(event.request);
        if (cachedResponse) {
          return cachedResponse;
        }
        try {
          const networkResponse = await fetch(event.request);
          if (networkResponse.ok) {
            cache.put(event.request, networkResponse.clone());
          }
          return networkResponse;
        } catch (error) {
          return cachedResponse || Response.error();
        }
      })
    );
    return;
  }

  // Strategy 1: HTML Navigation requests -> Network-First (fallback to Cache when offline)
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            cacheResponseInBackground(event, event.request, networkResponse);
          }
          return networkResponse;
        })
        .catch(async () => {
          const cachedResponse =
            (await caches.match(event.request, { ignoreSearch: true })) ||
            (await caches.match('./index.html')) ||
            (await caches.match('./'));
          return cachedResponse || Response.error();
        })
    );
    return;
  }

  // Strategy 2A: JSONL Vocabulary & Question Templates -> Stale-While-Revalidate
  // Returns cached 8.26 MB data immediately on repeat visits while refreshing in background.
  if (requestUrl.pathname.endsWith('.jsonl')) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cachedResponse = await cache.match(event.request, { ignoreSearch: true });
        const networkPromise = fetch(event.request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              cache.put(event.request, networkResponse.clone());
            }
            return networkResponse;
          })
          .catch(() => null);

        if (cachedResponse) {
          event.waitUntil(networkPromise);
          return cachedResponse;
        }
        const networkResponse = await networkPromise;
        return networkResponse || Response.error();
      })
    );
    return;
  }

  // Strategy 2B: Application Scripts, Styles, and Config -> Network-First (fallback to Cache when offline)
  // Ensures newest code and UI updates deployed to GitHub Pages apply immediately without getting trapped in stale cache!
  if (
    event.request.destination === 'script' ||
    event.request.destination === 'style' ||
    requestUrl.pathname.endsWith('.js') ||
    requestUrl.pathname.endsWith('.css') ||
    requestUrl.pathname.endsWith('.json')
  ) {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            cacheResponseInBackground(event, event.request, networkResponse);
          }
          return networkResponse;
        })
        .catch(async () => {
          const cachedResponse = await caches.match(event.request, { ignoreSearch: true });
          return cachedResponse || Response.error();
        })
    );
    return;
  }

  // Strategy 3: Other static assets (images, icons) -> Cache-First, fallback to Network
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }

      return fetch(event.request)
        .then((networkResponse) => {
          if (!networkResponse || networkResponse.status !== 200 || networkResponse.type !== 'basic') {
            return networkResponse;
          }

          cacheResponseInBackground(event, event.request, networkResponse);
          return networkResponse;
        })
        .catch(() => Response.error());
    })
  );
});
