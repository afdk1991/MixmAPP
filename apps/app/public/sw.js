/* MixmAPP H5 Service Worker
 *
 * 策略（保守，避免把动态数据缓存成脏数据）：
 * - 只处理同源 GET；跨域 API / 图片 CDN 一律不拦截。
 * - 同域 /api/ 与 /media/ 一律不缓存（账户、订单、商品目录、媒体都是动态的）。
 * - 导航请求网络优先，离线时回退 app shell（H5 为 hash 路由，导航 URL 恒为壳页）。
 * - /assets/ 与 /static/ 带构建内容 hash，缓存优先；manifest 同理。
 * - 缓存名带构建版本（由 scripts/build-h5.mjs 注入 __MIXMAPP_VERSION__），
 *   activate 时清掉其它 mixmapp-shell-* 旧缓存，发版不会让用户卡在旧版。
 *
 * 路径一律基于 self.registration.scope 构造，兼容根路径与 /mixmapp/ 之类子路径部署。
 */
'use strict';

const CACHE = 'mixmapp-shell-__MIXMAPP_VERSION__';
const SCOPE = self.registration.scope;
const SHELL_URL = new URL('./', SCOPE).href;
const SHELL = [
  SHELL_URL,
  new URL('manifest.webmanifest', SCOPE).href,
  new URL('static/logo-192.png', SCOPE).href,
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .catch(() => {}) // 预缓存单项失败不让 SW 卡在 installing
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('mixmapp-shell-') && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) return;

  const pathname = url.pathname;
  // 动态数据不缓存：同域反代 /api/、/media/，兼容子路径部署（…/mixmapp/api/v1）。
  if (/(^|\/)(api|media)\//.test(pathname)) return;

  // 导航：网络优先，成功即刷新 app shell 缓存；离线回退缓存的壳页。
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(SHELL_URL, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(SHELL_URL).then((hit) => hit || Response.error())),
    );
    return;
  }

  // 带内容 hash 的构建产物与静态图标：缓存优先。
  if (/\/(assets|static)\//.test(pathname) || /\/manifest\.webmanifest$/.test(pathname)) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
            }
            return res;
          }),
      ),
    );
    return;
  }

  // 其余同源 GET：网络优先，离线回退。
  event.respondWith(
    fetch(req).catch(() => caches.match(req).then((hit) => hit || Response.error())),
  );
});
