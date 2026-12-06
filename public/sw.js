const CACHE_NAME = 'ninjaplay-shell-v1';

const FIREBASE_AND_AUTH_HOSTS = [
  'firebaseio.com',
  'googleapis.com',
  'gstatic.com',
  'firebaseapp.com',
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com',
  'accounts.google.com',
];

const PRECACHE_URLS = [
  '/',
  '/manifest.webmanifest',
  '/icons/logo-master.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
  '/icons/favicon-32.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

function shouldBypassCache(url) {
  if (!url || url.protocol !== 'http:' && url.protocol !== 'https:') {
    return true;
  }
  const host = url.hostname.toLowerCase();
  for (const domain of FIREBASE_AND_AUTH_HOSTS) {
    if (host === domain || host.endsWith(`.${domain}`)) {
      return true;
    }
  }
  if (url.origin !== self.location.origin) {
    return true;
  }
  if (
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/node_modules/') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/downloads/')
  ) {
    return true;
  }
  return false;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let parsedUrl;
  try {
    parsedUrl = new URL(req.url);
  } catch {
    return;
  }

  // Strictly leave Firebase Auth, RTDB, Google OAuth, and APK downloads untouched
  if (shouldBypassCache(parsedUrl)) {
    return;
  }

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/', copy).catch(() => {}));
          }
          return res;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          return (await cache.match(req)) || (await cache.match('/')) || Response.error();
        })
    );
    return;
  }

  const isStaticAsset =
    parsedUrl.pathname.startsWith('/icons/') ||
    parsedUrl.pathname.startsWith('/assets/') ||
    parsedUrl.pathname.startsWith('/art/') ||
    parsedUrl.pathname === '/manifest.webmanifest';

  if (!isStaticAsset) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(req);
      const networkPromise = fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            cache.put(req, res.clone()).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);

      return cached || networkPromise;
    })
  );
});
