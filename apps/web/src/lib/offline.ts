"use client";

import { useSyncExternalStore } from "react";

/**
 * 오프라인 지원(서비스 워커 public/sw.js)과 화면을 잇는 함수들.
 * 서비스 워커는 배포(프로덕션)에서만 켠다. 개발 서버는 코드가 수시로 바뀌는데, 저장본이 남으면 옛 코드를 보게 된다.
 */
const enabled = () => typeof window !== "undefined" && "serviceWorker" in navigator && process.env.NODE_ENV === "production";

export function registerServiceWorker() {
  if (!enabled()) return;
  // updateViaCache: "none" → sw.js 자체는 브라우저 캐시를 거치지 않고 늘 새로 확인 (새 배포가 바로 적용되게)
  navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
    // 등록에 실패해도 앱은 평소처럼 동작한다 (오프라인 저장만 안 될 뿐)
  });
}

/** 서비스 워커에 메시지를 보내고 답을 기다린다 */
async function ask<T>(message: unknown, timeoutMs = 60_000): Promise<T | null> {
  if (!enabled()) return null;
  // 서비스 워커 등록이 실패했으면 ready가 영영 끝나지 않으므로, 기다리는 시간에 한도를 둔다
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs));
  const answer = (async () => {
    const worker = (await navigator.serviceWorker.ready).active;
    if (!worker) return null;
    return new Promise<T>((resolve) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = (e) => resolve(e.data as T);
      worker.postMessage(message, [channel.port2]);
    });
  })();
  return Promise.race([answer, timeout]);
}

const savedAtKey = (tripId: number) => `kc-offline-${tripId}`;
const SAVED_EVENT = "kc-offline-saved";

/**
 * 여행 하나를 휴대폰에 미리 저장한다: 다섯 탭 화면 + 데이터 + 바우처 파일.
 * 연결된 상태에서 여행을 열 때마다 부른다 (같은 여행은 5분에 한 번만, 바우처가 바뀌면 바로).
 */
export async function saveTripForOffline(tripId: number, voucherUrls: string[]) {
  if (!enabled() || !navigator.onLine) return;
  const fingerprint = voucherUrls.join(",");
  const last = readSaved(tripId);
  if (last && last.fingerprint === fingerprint && Date.now() - last.savedAt < 5 * 60_000) return;

  const base = `/trips/${tripId}`;
  const result = await ask<{ ok: boolean; savedAt: number }>({
    type: "warm",
    pages: ["/", base, `${base}/itinerary`, `${base}/bookings`, `${base}/settlement`, `${base}/today`],
    data: [
      "/api/auth/session",
      "/api/trips",
      `/api/trips/${tripId}`,
      `/api/trips/${tripId}/places`,
      `/api/trips/${tripId}/itinerary`,
      `/api/trips/${tripId}/bookings`,
      `/api/trips/${tripId}/expenses`,
      `/api/trips/${tripId}/settlement`,
      `/api/trips/${tripId}/checklist`,
      ...voucherUrls,
    ],
  });
  if (!result?.ok) return;
  localStorage.setItem(savedAtKey(tripId), JSON.stringify({ savedAt: result.savedAt, fingerprint }));
  window.dispatchEvent(new Event(SAVED_EVENT));
}

function readSaved(tripId: number): { savedAt: number; fingerprint: string } | null {
  try {
    return JSON.parse(localStorage.getItem(savedAtKey(tripId)) ?? "null");
  } catch {
    return null;
  }
}

/** 이 여행을 마지막으로 휴대폰에 저장한 시각 (없으면 null) */
export function useOfflineSavedAt(tripId: number): number | null {
  return useSyncExternalStore(
    (onChange) => {
      window.addEventListener(SAVED_EVENT, onChange);
      window.addEventListener("storage", onChange);
      return () => {
        window.removeEventListener(SAVED_EVENT, onChange);
        window.removeEventListener("storage", onChange);
      };
    },
    () => readSaved(tripId)?.savedAt ?? null,
    () => null,
  );
}

/** 여행을 지우거나 나갔을 때: "휴대폰에 저장됨" 표시를 지운다 */
export function forgetTripOffline(tripId: number) {
  localStorage.removeItem(savedAtKey(tripId));
  window.dispatchEvent(new Event(SAVED_EVENT));
}

/** 로그아웃할 때: 저장해 둔 화면·데이터를 지운다 (같은 휴대폰을 다른 사람이 써도 보이지 않게) */
export async function forgetOfflineData() {
  for (const key of Object.keys(localStorage)) if (key.startsWith("kc-offline-")) localStorage.removeItem(key);
  window.dispatchEvent(new Event(SAVED_EVENT));
  await ask({ type: "forget" }, 3000);
}

/** 지금 인터넷에 연결돼 있는지. 연결이 바뀌면 화면이 저절로 다시 그려진다 */
export function useOnline(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      window.addEventListener("online", onChange);
      window.addEventListener("offline", onChange);
      return () => {
        window.removeEventListener("online", onChange);
        window.removeEventListener("offline", onChange);
      };
    },
    () => navigator.onLine,
    () => true,
  );
}
