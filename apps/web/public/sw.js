/**
 * 김총무 서비스 워커: 인터넷이 끊겨도 한 번 저장한 여행 화면·데이터·바우처를 연다.
 *
 * 서비스 워커는 브라우저와 서버 사이에서 요청을 가로채는 작은 프로그램이다.
 * 이 파일은 번들러를 거치지 않고 그대로 배포된다(public/). 그래서 일부러 의존성 없이 짧게 썼다.
 *
 * 저장 규칙
 * - 화면(HTML)과 데이터(/api GET): "네트워크 우선". 연결되면 늘 새로 받아 저장해 두고,
 *   연결이 없거나 4초 넘게 응답이 없으면 저장해 둔 것을 돌려준다. (해외 로밍처럼 느린 연결 대비)
 * - 앱 코드(/_next/static): 파일 이름에 내용 해시가 붙어 바뀌지 않으므로 "저장본 우선".
 * - 실시간 알림(SSE), 로그인, 장소 검색은 저장하지 않는다(저장해 봐야 의미가 없거나 개인정보만 남는다).
 * - 서버가 401(로그인 풀림)을 주면 저장해 둔 화면·데이터를 모두 지운다. 다른 사람이 같은 기기로 볼 수 없게.
 */

const STATIC_CACHE = "kc-static-v1";
const PAGE_CACHE = "kc-pages";
const DATA_CACHE = "kc-data";
const NETWORK_TIMEOUT_MS = 4000;
const MAX_STATIC_ENTRIES = 400;

self.addEventListener("install", () => {
  // 새 버전이 나오면 기다리지 않고 바로 바꾼다 (이 워커는 저장 규칙만 있고 화면 상태를 들고 있지 않다)
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // 이름이 바뀐 예전 앱 코드 저장소는 지운다
      for (const key of await caches.keys()) {
        if (key.startsWith("kc-static-") && key !== STATIC_CACHE) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // 지도 타일 같은 바깥 주소는 건드리지 않는다

  if (url.pathname.startsWith("/api/")) {
    if (!shouldStoreApi(url.pathname)) return;
    event.respondWith(networkFirst(req, DATA_CACHE));
    return;
  }
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(req));
    return;
  }
  if (req.mode === "navigate") {
    event.respondWith(networkFirst(req, PAGE_CACHE, pageKey(url)).then((res) => res ?? offlinePage()));
  }
});

function shouldStoreApi(path) {
  if (path === "/api/auth/session") return true; // 로그인 여부(내 이름)는 오프라인에서도 필요
  if (path.startsWith("/api/auth/") || path.startsWith("/api/geo/") || path.startsWith("/api/health")) return false;
  if (path.endsWith("/events")) return false; // 실시간 알림 연결
  return true;
}

/** 화면 주소는 ?뒤를 떼고 저장한다 (같은 화면을 여러 벌 저장하지 않게) */
function pageKey(url) {
  return url.origin + url.pathname;
}

async function networkFirst(req, cacheName, key = req) {
  const cache = await caches.open(cacheName);
  const network = fetch(req).then(async (res) => {
    if (res.status === 401) await forgetUserData();
    else if (res.ok && res.type === "basic") await cache.put(key, res.clone());
    return res;
  });
  network.catch(() => {}); // 저장본을 먼저 돌려준 뒤 네트워크가 실패해도 오류로 남기지 않는다
  const saved = await cache.match(key, { ignoreVary: true });
  if (!saved) {
    try {
      return await network;
    } catch {
      return cacheName === PAGE_CACHE ? undefined : offlineJson();
    }
  }
  // 저장본이 있으면: 네트워크가 4초 안에 답하면 새 것, 아니면 저장본 (네트워크 응답은 뒤에서 저장을 마저 한다)
  const timeout = new Promise((resolve) => setTimeout(() => resolve(null), NETWORK_TIMEOUT_MS));
  try {
    return (await Promise.race([network, timeout])) ?? saved;
  } catch {
    return saved;
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(STATIC_CACHE);
  const saved = await cache.match(req);
  if (saved) return saved;
  const res = await fetch(req);
  if (res.ok) {
    await cache.put(req, res.clone());
    void trim(cache);
  }
  return res;
}

/** 배포가 쌓이면 예전 앱 코드가 계속 늘어나니 오래된 것부터 지운다 */
async function trim(cache) {
  const keys = await cache.keys();
  for (const key of keys.slice(0, Math.max(0, keys.length - MAX_STATIC_ENTRIES))) await cache.delete(key);
}

async function forgetUserData() {
  await Promise.all([caches.delete(PAGE_CACHE), caches.delete(DATA_CACHE)]);
}

function offlineJson() {
  return new Response(JSON.stringify({ error: "offline" }), {
    status: 503,
    headers: { "Content-Type": "application/json" },
  });
}

/** 한 번도 저장한 적 없는 화면을 오프라인에서 열었을 때 */
function offlinePage() {
  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>연결 없음 · 김총무</title><style>body{font-family:system-ui,sans-serif;margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;text-align:center;padding:24px;color:#0f172a}
p{color:#475569;line-height:1.6}a{display:inline-block;margin-top:16px;padding:10px 18px;border-radius:8px;background:#059669;color:#fff;text-decoration:none;font-weight:600}</style></head>
<body><main><h1>인터넷에 연결되어 있지 않아요</h1><p>이 화면은 아직 휴대폰에 저장되지 않았어요.<br>연결된 곳에서 한 번 열어 두면 다음부터는 인터넷 없이도 열려요.</p><a href="/">처음 화면으로</a></main></body></html>`;
  return new Response(html, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

/**
 * 미리 저장하기: 여행을 열면 화면이 이 메시지를 보낸다.
 * 다섯 탭 화면 + 그 화면들이 쓰는 앱 코드 + 데이터 + 바우처 파일을 한 번에 저장해,
 * 한 번도 안 열어 본 탭도 오프라인에서 열리게 한다.
 */
self.addEventListener("message", (event) => {
  const msg = event.data;
  if (msg?.type === "warm") event.waitUntil(warm(msg).then((result) => event.ports[0]?.postMessage(result)));
  if (msg?.type === "forget") event.waitUntil(forgetUserData().then(() => event.ports[0]?.postMessage({ ok: true })));
});

async function warm({ pages = [], data = [] }) {
  const [pageCache, dataCache, staticCache] = await Promise.all([
    caches.open(PAGE_CACHE),
    caches.open(DATA_CACHE),
    caches.open(STATIC_CACHE),
  ]);
  let failed = 0;
  const scripts = new Set();

  await Promise.all(
    pages.map(async (path) => {
      try {
        const res = await fetch(path, { credentials: "include" });
        if (!res.ok) return void failed++;
        const html = await res.clone().text();
        for (const m of html.matchAll(/\/_next\/static\/[^"'\s\\)]+/g)) scripts.add(m[0]);
        await pageCache.put(pageKey(new URL(path, self.location.origin)), res);
      } catch {
        failed++;
      }
    }),
  );

  await Promise.all(
    [...scripts].map(async (path) => {
      if (await staticCache.match(path)) return;
      try {
        const res = await fetch(path);
        if (res.ok) await staticCache.put(path, res);
      } catch {
        // 앱 코드 하나 못 받은 건 다음 저장 때 다시 시도된다
      }
    }),
  );

  await Promise.all(
    data.map(async (path) => {
      try {
        const res = await fetch(path, { credentials: "include" });
        if (res.status === 401) return void (await forgetUserData());
        if (res.ok) await dataCache.put(path, res);
        else failed++;
      } catch {
        failed++;
      }
    }),
  );

  return { ok: failed === 0, failed, savedAt: Date.now() };
}

/**
 * 알림(웹 푸시)
 * 서버가 보낸 알림은 휴대폰이 앱을 열지 않아도 이 워커가 받아서 띄운다.
 * 내용: { title, body, url, tag } — tag가 같으면 새 알림이 예전 알림을 덮는다(같은 일로 알림이 쌓이지 않게).
 */
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data?.text() };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "김총무", {
      body: data.body || "",
      tag: data.tag,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { url: typeof data.url === "string" && data.url.startsWith("/") ? data.url : "/" },
    }),
  );
});

/** 알림을 누르면: 이미 열린 김총무 창이 있으면 그 창을 그 화면으로, 없으면 새로 연다 */
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = windows.find((w) => new URL(w.url).origin === self.location.origin);
      if (open) {
        await open.focus();
        return open.navigate(url);
      }
      return self.clients.openWindow(url);
    })(),
  );
});
