/* 마카오 10주년 여행 보드 — 오프라인 지원 서비스 워커
   화면(문서)은 네트워크 우선, 나머지 자원은 stale-while-revalidate 로
   업데이트를 반영하면서도 비행기·지하철처럼 네트워크가 없을 때 열리도록 합니다.
   Firebase(실시간 동기화) 요청은 절대 캐시하지 않고 네트워크로 그대로 보냅니다. */
const CACHE = 'macao-trip-board-v3';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];

// 실시간 동기화·SDK 요청: 캐시 대상에서 제외 (항상 네트워크)
const NETWORK_ONLY = [
  'firebasedatabase.app',
  'firebaseio.com',
  'firebaseapp.com',
  'gstatic.com',
  'googleapis.com'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // 다른 출처(Firebase RTDB·Firebase SDK 등)는 서비스 워커가 손대지 않고 네트워크로 통과
  if (url.origin !== self.location.origin) return;
  if (NETWORK_ONLY.some((host) => url.hostname.endsWith(host))) return;

  // 문서 요청: 네트워크 우선 → 실패하면 캐시된 index.html
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put('./index.html', copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
    );
    return;
  }

  // 그 밖의 자원: 캐시 우선 + 뒤에서 갱신 (stale-while-revalidate)
  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
