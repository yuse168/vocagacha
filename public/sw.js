// ホーム画面から開いたときに速く出すための最小の Service Worker。
// 自分のサイトのファイルだけを扱う（YouTube のサムネイル・動画・フォントは触らない）。
const CACHE = 'vocagacha-v3';
const SCOPE = self.registration.scope;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll([SCOPE, `${SCOPE}manifest.webmanifest`, `${SCOPE}icon-192.png`])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith(SCOPE)) return;
  const isAsset = new URL(req.url).pathname.includes('/assets/');
  if (isAsset) {
    // 名前にハッシュが付くので、一度取ったら使い回す
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            const copy = res.clone();
            if (res.ok) caches.open(CACHE).then((c) => c.put(req, copy));
            return res;
          })
      )
    );
  } else if (req.url.startsWith(`${SCOPE}songs.json`)) {
    // 曲のデータ：ネットから新しいものを取り、つながらないときだけ保存分
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          if (res.ok) caches.open(CACHE).then((c) => c.put(`${SCOPE}songs.json`, copy));
          return res;
        })
        .catch(() => caches.match(`${SCOPE}songs.json`))
    );
  } else if (req.mode === 'navigate') {
    // ページはまずネットから（更新がすぐ届くように）。つながらないときだけ保存分
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          if (res.ok) caches.open(CACHE).then((c) => c.put(SCOPE, copy));
          return res;
        })
        .catch(() => caches.match(SCOPE))
    );
  }
});
