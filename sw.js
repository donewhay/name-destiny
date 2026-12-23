const CACHE_NAME = "xu-name-destiny-pwa-v10";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./calendar-engine.js",
  "./bazi-wuxing.js",
  "./ziwei-north.js",
  "./chart-views.js",
  "./yun-formula.js",
  "./manifest.json",
  "./icon-180.png",
  "./icon-192.png",
  "./icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  // 非 GET 請求（例如單向上傳至 Google 試算表的 POST）直接交由網路處理
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  // 跨網域請求（例如試算表、線上康熙字典）不快取、不攔截
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === "basic") {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached || caches.match("./index.html"));

      // 優先回傳本機快取以達秒開與完全離線可用，同時背景更新最新檔案
      return cached || networkFetch;
    })
  );
});
