const CACHE_NAME = "xu-name-destiny-pwa-v13";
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

  // version.json 永遠不快取，確保即時檢查更新
  if (url.pathname.endsWith("/version.json")) {
    event.respondWith(fetch(req, { cache: "no-store" }));
    return;
  }

  // 圖示等靜態圖片採快取優先（Cache-First）
  if (/\.(png|jpg|jpeg|svg|ico|webp)$/i.test(url.pathname)) {
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.status === 200 && res.type === "basic") {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  // HTML / JS / manifest 採網路優先（Network-First），確保更新後立即可見最新功能，離線時自動退回本機快取
  event.respondWith(
    fetch(req, { cache: "no-cache" })
      .then((res) => {
        if (res && res.status === 200 && res.type === "basic") {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() =>
        caches.match(req, { ignoreSearch: true }).then((cached) => cached || caches.match("./index.html"))
      )
  );
});
