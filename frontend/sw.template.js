/* Locket Web service worker. Generated at build time from frontend/sw.template.js (vite.config.js fills
 * in VERSION and SHELL).
 *
 * What it caches: only the app shell - index.html, the hashed JS/CSS bundles and the icons. These are
 * the same for every user and contain no personal data.
 * What it never touches: /api/* (session, moments, chat, media...). Those always go to the network, so
 * tokens, messages and photos are never written to Cache Storage.
 */
const VERSION = '__VERSION__';
const SHELL = __SHELL__;
const SHELL_CACHE = `locket-shell-${VERSION}`;
const MEDIA_CACHE = 'locket-media-v1';
const MAX_MEDIA_ENTRIES = 300;

function isImmutableMediaRequest(req, url) {
  if (req.method !== 'GET') return false;
  if (req.headers.get('range')) return false;
  // Same-origin thumbnails (/api/thumb or /api/media?w=...)
  if (url.origin === self.location.origin) {
    return url.pathname === '/api/thumb' || (url.pathname === '/api/media' && url.searchParams.has('w'));
  }
  // Direct immutable CDN images from Firebase Storage & Locket CDNs (skip large videos)
  const host = url.hostname.toLowerCase();
  const isCdnHost = host === 'firebasestorage.googleapis.com'
    || host === 'storage.googleapis.com'
    || host === 'locket-img.appspot.com'
    || host === 'lh3.googleusercontent.com'
    || host === 'locketcamera.com'
    || host.endsWith('.locketcamera.com');
  if (!isCdnHost) return false;
  const lowerPath = (url.pathname + url.search).toLowerCase();
  if (req.destination === 'video' || lowerPath.includes('/videos/') || /\.(mp4|mov|m4v|webm)(\?|$|%)/.test(lowerPath)) {
    return false;
  }
  return true;
}

async function trimMediaCache(cache) {
  try {
    const keys = await cache.keys();
    if (keys.length <= MAX_MEDIA_ENTRIES) return;
    const overflow = keys.length - MAX_MEDIA_ENTRIES;
    await Promise.all(keys.slice(0, overflow).map((k) => cache.delete(k)));
  } catch { /* ignore quota trim errors */ }
}

self.addEventListener('install', (event) => {
  // 'reload' skips the HTTP cache so a new version never precaches stale files
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    // Preserve MEDIA_CACHE across app shell updates so cached Feed/History photos stay instant
    await Promise.all(names.filter((n) => n.startsWith('locket-') && n !== SHELL_CACHE && n !== MEDIA_CACHE).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  const type = event.data && event.data.type;
  if (type === 'SKIP_WAITING') self.skipWaiting();
  if (type === 'GET_VERSION' && event.ports[0]) event.ports[0].postMessage({ version: VERSION });
});

const shellPaths = new Set(SHELL);

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // CacheFirst (up to 300 entries, FIFO eviction) for immutable Locket/Firebase CDN photos & /api/thumb
  if (isImmutableMediaRequest(req, url)) {
    event.respondWith((async () => {
      const cache = await caches.open(MEDIA_CACHE);
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res && (res.ok || res.type === 'opaque')) {
        cache.put(req, res.clone()).then(() => trimMediaCache(cache)).catch(() => {});
      }
      return res;
    })());
    return;
  }

  if (url.origin !== self.location.origin) return;          // fonts etc.: browser HTTP cache
  if (url.pathname.startsWith('/api/')) return;              // private API JSON: network only, never cached
  if (url.pathname === '/sw.js' || url.pathname === '/manifest.webmanifest' || url.pathname.startsWith('/pwa-icon/')) return;

  if (req.mode === 'navigate') {
    // network first so a deploy is picked up; offline -> the cached shell (the app then shows its offline screen)
    event.respondWith((async () => {
      try {
        return await fetch(req);
      } catch {
        const cache = await caches.open(SHELL_CACHE);
        return (await cache.match('/')) || Response.error();
      }
    })());
    return;
  }

  if (shellPaths.has(url.pathname) || url.pathname.startsWith('/assets/') || url.pathname.startsWith('/booth/')) {
    // hashed, immutable files: cache first
    event.respondWith((async () => {
      const cache = await caches.open(SHELL_CACHE);
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      const res = await fetch(req);
      // hashed bundles and the photobooth art (stickers, textures) are kept after first use
      if (res.ok && (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/booth/'))) cache.put(req, res.clone());
      return res;
    })());
  }
});

/* Real Web Push Notifications (RFC 8291 + VAPID) */
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'Locket';
  const options = {
    body: data.body || 'Bạn có khoảnh khắc mới trên Locket!',
    icon: data.icon || '/icons/icon-192.png',
    badge: '/icons/favicon-32.png',
    tag: data.tag || 'locket',
    renotify: true,
    vibrate: [100, 40, 100],
    data: { url: data.url || '/' },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil((async () => {
    const allClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of allClients) {
      if (client.url.startsWith(self.location.origin) && 'focus' in client) {
        await client.focus();
        if (targetUrl !== '/' && 'navigate' in client) {
          try { await client.navigate(targetUrl); } catch { /* ignore */ }
        }
        return;
      }
    }
    if (self.clients.openWindow) await self.clients.openWindow(targetUrl);
  })());
});
