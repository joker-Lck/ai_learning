/* 启智 AI 学习助手 — PWA Service Worker
 * 界面热更新优先：HTML/JS 走网络，避免「版本号变了、界面还是旧的」。
 */
const VERSION = 'qizhi-pwa-v3';
const SHELL_CACHE = `${VERSION}-shell`;
const RUN_CACHE = `${VERSION}-runtime`;
const OFFLINE_URL = '/offline.html';

const PRECACHE_URLS = [
  OFFLINE_URL,
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
  '/favicon.ico',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('qizhi-pwa-') && k !== SHELL_CACHE && k !== RUN_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

async function networkFirst(req) {
  try {
    const res = await fetch(req);
    if (res && res.ok) {
      const copy = res.clone();
      caches.open(RUN_CACHE).then((c) => c.put(req, copy)).catch(() => {});
    }
    return res;
  } catch {
    const hit = await caches.match(req);
    return hit || Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // API 始终网络
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/ws/')) return;

  // 页面 / /app 界面：网络优先
  if (req.mode === 'navigate' || url.pathname.startsWith('/app')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(RUN_CACHE).then((c) => c.put(req, copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(req).then((h) => h || caches.match(OFFLINE_URL)))
    );
    return;
  }

  // JS/CSS：网络优先，保证热更新能立刻生效
  if (req.destination === 'style' || req.destination === 'script' || url.pathname.startsWith('/_next/')) {
    event.respondWith(networkFirst(req));
    return;
  }

  // 图片等：缓存优先
  if (req.destination === 'image' || req.destination === 'font' || req.destination === 'icon') {
    event.respondWith(
      caches.match(req).then((hit) => {
        const net = fetch(req)
          .then((res) => {
            if (res && res.ok) {
              const copy = res.clone();
              caches.open(RUN_CACHE).then((c) => c.put(req, copy)).catch(() => {});
            }
            return res;
          })
          .catch(() => hit);
        return hit || net;
      })
    );
    return;
  }

  event.respondWith(networkFirst(req));
});
