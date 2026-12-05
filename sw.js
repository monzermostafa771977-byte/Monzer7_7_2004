/* Administrative Affairs PWA app shell. Bump CACHE_NAME for each published release. */
var CACHE_NAME = 'admin-affairs-pwa-v21-1';
var REQUIRED_SHELL = ['./', './index.html'];
var OPTIONAL_SHELL = ['./manifest.webmanifest', './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png'];
var OWN_CACHE_PREFIXES = ['admin-affairs-pwa-'];

function shellRequest(path) {
  return new Request(new URL(path, self.registration.scope).href, { cache: 'reload' });
}

self.addEventListener('install', function(event) {
  event.waitUntil((async function() {
    var cache = await caches.open(CACHE_NAME);

    // These two HTML responses are the only resources required to boot the
    // self-contained app offline. addAll rejects installation if either fails.
    await cache.addAll(REQUIRED_SHELL.map(shellRequest));

    // Missing icons/manifest should not prevent an already published app shell
    // from working offline. Try each auxiliary file independently.
    await Promise.all(OPTIONAL_SHELL.map(function(path) {
      return cache.add(shellRequest(path)).catch(function(error) {
        console.warn('[Administrative Affairs] Optional offline asset was not cached:', path, error);
      });
    }));

    await self.skipWaiting();
  })());
});

self.addEventListener('activate', function(event) {
  event.waitUntil(
    caches.keys().then(function(keys) {
      return Promise.all(keys.map(function(key) {
        var isOurCache = OWN_CACHE_PREFIXES.some(function(prefix) { return key.indexOf(prefix) === 0; });
        if (isOurCache && key !== CACHE_NAME) return caches.delete(key);
      }));
    }).then(function() { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function(event) {
  var request = event.request;
  var requestURL = new URL(request.url);

  // Keep APIs, model hosts, and all other cross-origin requests outside this shell cache.
  if (request.method !== 'GET' || requestURL.origin !== self.location.origin) return;

  event.respondWith((async function() {
    var cache = await caches.open(CACHE_NAME);
    var cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;

    try {
      var response = await fetch(request);

      // A navigation can receive an HTTP error page (rather than a rejected
      // fetch) when the host is unavailable or misconfigured. Prefer the app shell.
      if (request.mode === 'navigate' && (!response || !response.ok)) {
        var errorFallback = await cache.match(new URL('./index.html', self.registration.scope).href);
        if (errorFallback) return errorFallback;
      }

      if (response && response.ok && response.type === 'basic') {
        await cache.put(request, response.clone()).catch(function() {});
      }
      return response;
    } catch (error) {
      if (request.mode === 'navigate') {
        var fallbackURL = new URL('./index.html', self.registration.scope).href;
        var fallback = await cache.match(fallbackURL);
        if (fallback) return fallback;
      }
      return new Response('هذا المورد غير متاح دون اتصال بالإنترنت.', {
        status: 503,
        statusText: 'Offline',
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    }
  })());
});
