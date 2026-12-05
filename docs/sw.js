/* 升维 · Service Worker
 *
 * 缓存名由 tools/build_deploy.mjs 在打包时按 app.js 里的 APP_VERSION 自动写入。
 *
 * 设计要点：
 * 1) 页面和脚本必须永远同版本 —— 靠 index.html 里的 ?v=版本号 保证，
 *    所以这里不做「按固定文件名预缓存」，避免旧脚本被当成新脚本使用。
 * 2) 网络优先：联网时永远拿最新；断网时回退缓存。
 * 3) 图标这类基本不变的东西走缓存优先。
 */
const CACHE = 'shengwei-v2.3.2';

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(['./', './index.html', './manifest.webmanifest']))
      .catch(() => { })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// 网络优先：保证改了代码立刻生效；断网时回退缓存
function networkFirst(req) {
  return fetch(req).then(res => {
    const copy = res.clone();
    caches.open(CACHE).then(c => c.put(req, copy)).catch(() => { });
    return res;
  }).catch(() => caches.match(req).then(r => r || caches.match('./index.html')));
}

// 缓存优先：图标这类不变的资源
function cacheFirst(req) {
  return caches.match(req).then(hit => hit || fetch(req).then(res => {
    const copy = res.clone();
    caches.open(CACHE).then(c => c.put(req, copy)).catch(() => { });
    return res;
  }));
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== location.origin) return;

  if (req.mode === 'navigate') { e.respondWith(networkFirst(req)); return; }

  const path = new URL(req.url).pathname;
  if (/\.(png|svg|ico|woff2?)$/i.test(path)) { e.respondWith(cacheFirst(req)); return; }

  e.respondWith(networkFirst(req));
});
