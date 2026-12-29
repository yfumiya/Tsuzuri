// 通信できるときは最新版、できないときは保存済みの版を使う
const CACHE = 'tsuzuri-v2';
// 大きくて変わらない辞書は、保存済みのものを優先する
const DICT = ['dict.txt', 'conn.txt'];
const FILES = ['./', 'special-elite.woff2', 'manifest.webmanifest', 'kanji.js', ...DICT, 'icon-typewriter-192.png', 'icon-typewriter-512.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('tsuzuri-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (DICT.some(f => e.request.url.endsWith('/' + f))) {
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
    return;
  }
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./'))));
});
