/* TaoMenu Service Worker — 静态资源缓存 + Web Push 接单提醒 */
const CACHE = 'taomenu-static-v2';
const SHELL = [
  '/manifest.webmanifest',
  '/brand/taomenu-mark.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-512-maskable.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL).catch(() => undefined))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const isStaticAsset =
    url.origin === self.location.origin &&
    (url.pathname === '/manifest.webmanifest' ||
      url.pathname.startsWith('/_next/static/') ||
      url.pathname.startsWith('/brand/') ||
      url.pathname.startsWith('/icons/'));

  // 登录后页面、顾客菜单、RSC 和 API 都可能包含实时或用户数据，必须直接走网络。
  if (!isStaticAsset) return;

  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response.ok && url.origin === self.location.origin) {
            const copy = response.clone();
            void caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached || network;
    }),
  );
});

self.addEventListener('push', (event) => {
  let data = {
    title: 'TaoMenu',
    body: 'New order',
    url: '/terminal',
    tag: 'taomenu-order',
  };
  try {
    if (event.data) {
      const parsed = event.data.json();
      data = { ...data, ...parsed };
    }
  } catch {
    try {
      const text = event.data?.text();
      if (text) data.body = text;
    } catch {
      // keep defaults
    }
  }

  const options = {
    body: data.body || 'New order',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: data.tag || 'taomenu-order',
    renotify: true,
    data: {
      url: data.url || '/terminal',
      orderId: data.orderId,
      type: data.type,
      subscriptionId: data.subscriptionId,
    },
    vibrate: [200, 100, 200],
  };

  event.waitUntil(self.registration.showNotification(data.title || 'TaoMenu', options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || '/terminal';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client && client.url.includes(self.location.origin)) {
          void client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});

self.addEventListener('pushsubscriptionchange', (event) => {
  // 浏览器轮换 subscription 时优先直接上报服务端，同时通知已打开窗口做一次校验
  event.waitUntil(
    (async () => {
      try {
        let nextSub = event.newSubscription || null;
        if (!nextSub && event.oldSubscription?.options) {
          nextSub = await self.registration.pushManager.subscribe(event.oldSubscription.options);
        }
        if (nextSub) {
          const json = nextSub.toJSON();
          if (json?.endpoint && json?.keys?.p256dh && json?.keys?.auth) {
            await fetch('/api/push/subscription-change', {
              method: 'POST',
              credentials: 'same-origin',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                oldEndpoint: event.oldSubscription?.endpoint ?? null,
                subscription: {
                  endpoint: json.endpoint,
                  keys: {
                    p256dh: json.keys.p256dh,
                    auth: json.keys.auth,
                  },
                },
              }),
            }).catch(() => undefined);
          }
        }
      } catch {
        // 失败时留待页面下次打开时校验并补救
      }

      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of clients) {
        client.postMessage({ type: 'pushsubscriptionchange' });
      }
    })(),
  );
});
