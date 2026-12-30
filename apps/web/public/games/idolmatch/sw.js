/* 星屑消消乐 Service Worker：静态资源离线缓存 + 网络更新 */
const VERSION = 'idol-match-v1.1.2';
const CORE = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './account.js',
  './leaderboard.js',
  './audio.js',
  './game-core.js',
  './levels.js',
  './content.js',
  './manifest.webmanifest',
  './assets/fonts/geist-latin-wght-normal.woff2',
  './assets/favicon.svg',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/icon-180.png',
  './assets/icon-maskable-512.png',
  './assets/og-cover.jpg',
  './assets/characters/a.webp',
  './assets/characters/b.webp',
  './assets/characters/c.webp',
  './assets/characters/d.webp',
  './assets/characters/e.webp',
  './assets/characters/f.webp',
  './assets/characters/g.webp',
  './assets/characters/h.webp',
  './assets/characters/i.webp',
  './assets/characters/j.webp',
  './assets/characters/k.webp',
  './assets/characters/l.webp',
  './assets/characters/m.webp',
  './assets/characters/n.webp',
  './assets/characters/o.webp',
  './assets/characters/p.webp',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(VERSION);
      await cache.addAll(CORE);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/__')) return;
  // 账号会话与刷新请求永远直连网络，绝不从缓存返回。
  if (url.pathname.startsWith('/api/')) return;

  const isNavigation = request.mode === 'navigate';
  event.respondWith(
    (async () => {
      const cache = await caches.open(VERSION);
      const cached = await cache.match(request, { ignoreSearch: true });

      const refresh = async () => {
        try {
          const response = await fetch(request);
          if (response && response.ok) await cache.put(request, response.clone());
          return response;
        } catch {
          return null;
        }
      };

      if (isNavigation) {
        const fresh = await refresh();
        if (fresh) return fresh;
        return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
      }

      const network = refresh().catch(() => null);
      if (cached) {
        event.waitUntil(network.then(() => undefined).catch(() => undefined));
        return cached;
      }
      const fresh = await network;
      if (fresh) return fresh;
      return new Response('Offline · 离线状态下页面资源尚未缓存', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    })(),
  );
});
