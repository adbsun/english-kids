// 小学英语零基础乐园 - Service Worker
// 策略：network-first（优先取服务器最新，离线/失败才回退缓存），
// 确保每次重新部署后用户都能拿到最新 JS/CSS/数据，不被旧缓存卡住。
const CACHE = 'english-kids-v6';
const SHELL = [
  '.',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './js/app.js',
  './js/game.js',
  './js/exercises.js',
  './js/math.js',
  './js/tts.js',
  './js/store.js',
  './js/data.js',
  './js/data-bundle.js',
  './js/phrases.js',
  './js/path.js',
  './assets/icon.svg',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './data/books.json',
  './data/basics.json',
  './data/game_levels.json',
  './data/phonetics.json',
  './data/phonics.json',
  './data/phrases.json',
  './data/ipa-table.json',
  './data/exercises/p1.json',
  './data/exercises/p2.json',
  './data/exercises/p3.json',
  './data/exercises/p4.json',
  './data/exercises/p5.json',
  './data/exercises/p6.json',
  './data/exercises/m7.json',
  './data/exercises/m8.json',
  './data/exercises/m9.json',
  './data/exercises_challenge.json',
  './data/math/p1.json',
  './data/math/p2.json',
  './data/math/p3.json',
  './data/math/p4.json',
  './data/math/p5.json',
  './data/math/p6.json',
  './data/math/m7.json',
  './data/math/m8.json',
  './data/math/m9.json',
  './data/math_challenge.json'
];

self.addEventListener('install', (e) => {
  // 预缓存外壳，便于离线首屏；skipWaiting 让新版本立即生效。
  // 逐文件缓存：任一资源 404 / 缺失都不应阻断整体安装（避免 addAll 单点失败拖垮 SW）。
  e.waitUntil(
    caches
      .open(CACHE)
      .then(async (c) => {
        for (const url of SHELL) {
          try {
            await c.add(url);
          } catch (err) {
            console.warn('[SW] 预缓存跳过（文件缺失或失败）：', url, err);
          }
        }
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        // 缓存成功的响应，供离线使用
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => { try { c.put(req, copy); } catch (err) {} });
        }
        return res;
      })
      .catch(() => caches.match(req)) // 离线/网络失败 → 回退缓存
  );
});
