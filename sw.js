/* Service worker для «Мой порядок».
   Задача: приложение открывается офлайн и быстро. Данные никуда не отправляются.

   Стратегии:
   - index.html и manifest  — network-first (всегда свежая версия, если есть сеть;
                              офлайн — из кэша), чтобы обновления доходили сразу.
   - иконки               — cache-first (они не меняются между релизами).

   ВАЖНО: при изменении CACHE_VERSION старый кэш удаляется при активации.
   Поднимайте версию при каждом релизе index.html. */
const CACHE_VERSION = 'my-order-v31';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon-512-maskable.png',
  './icon-180.png'
];

// Кэшируем «ядро» и заодно делаем предзагрузку при установке.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .catch(() => { /* если один ассет не закэшировался — не ломаем установку */ })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_VERSION)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;

  // Только GET; backend-запросы (если появятся) не кэшируем.
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Не трогаем запросы к другим сервисам (например, будущая синхронизация).
  if (url.origin !== self.location.origin) return;

  // Иконки и прочие статические картинки — из кэша.
  if (/\.(png|jpg|jpeg|svg|ico)$/i.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then((hit) => hit || fetch(req))
    );
    return;
  }

  // Главная страница и манифест — сначала сеть, офлайн — из кэша.
  const isAppShell =
    url.pathname.endsWith('/') ||
    url.pathname.endsWith('/index.html') ||
    url.pathname.endsWith('/manifest.webmanifest');

  if (isAppShell) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          // Кладём свежую копию в кэш, чтобы офлайн-режим не устарел.
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(req, copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
    );
  }
});
