"use client";

import { ApiError, apiFetch, API_BASE_URL } from "./api";

/**
 * 알림(웹 푸시) 켜기·끄기
 * 1. 서버에서 공개키를 받는다 (서버에 알림 키가 없으면 기능 자체를 숨긴다)
 * 2. 브라우저에 "알림 허용"을 묻고, 허용하면 브라우저가 이 기기 전용 구독(주소·암호화 키)을 만들어 준다
 * 3. 그 구독을 서버에 저장한다. 서버는 그 주소로 알림을 보낸다.
 */
export type PushState =
  | { kind: "unsupported" } // 이 브라우저는 알림을 못 받음
  | { kind: "needs-install" } // 아이폰: 홈 화면에 추가해야 받을 수 있음
  | { kind: "disabled" } // 서버에 알림 키가 없음
  | { kind: "blocked" } // 사용자가 알림을 차단함 (설정에서 풀어야 함)
  | { kind: "off" }
  | { kind: "on" };

const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent);
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || ("standalone" in navigator && navigator.standalone === true);

/** 서비스 워커(배포에서만 켜짐)가 준비될 때까지 잠깐 기다린다. 없으면 null → 알림 줄을 숨긴다 */
async function readyRegistration(): Promise<ServiceWorkerRegistration | null> {
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000));
  return Promise.race([navigator.serviceWorker.ready, timeout]);
}

async function fetchKey() {
  return apiFetch<{ enabled: boolean; publicKey: string | null }>("/api/push/key");
}

export async function readPushState(): Promise<PushState> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    // 아이폰 사파리는 홈 화면에 추가한 앱에서만 알림 기능이 생긴다
    return isIos() && !isStandalone() ? { kind: "needs-install" } : { kind: "unsupported" };
  }
  const key = await fetchKey();
  if (!key.enabled) return { kind: "disabled" };
  if (Notification.permission === "denied") return { kind: "blocked" };
  const registration = await readyRegistration();
  if (!registration) return { kind: "unsupported" };
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return { kind: "off" };
  // 브라우저엔 구독이 있어도 서버에 없을 수 있다 (다른 계정으로 로그인했거나 서버가 지웠거나)
  const { subscribed } = await apiFetch<{ subscribed: boolean }>(
    `/api/push/subscriptions/status?endpoint=${encodeURIComponent(subscription.endpoint)}`,
  );
  return { kind: subscribed ? "on" : "off" };
}

export async function turnOnPush(): Promise<PushState> {
  const key = await fetchKey();
  if (!key.enabled || !key.publicKey) return { kind: "disabled" };
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? { kind: "blocked" } : { kind: "off" };

  const registration = await readyRegistration();
  if (!registration) return { kind: "unsupported" };
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true, // 알림 없이 몰래 깨우는 건 브라우저가 허용하지 않는다
      applicationServerKey: base64UrlToBytes(key.publicKey),
    }));
  // 서버는 저장만 하고 내용 없이(204) 답하므로 apiFetch(JSON을 읽음) 대신 fetch를 바로 쓴다
  const res = await fetch(`${API_BASE_URL}/api/push/subscriptions`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(subscription.toJSON()),
  });
  if (!res.ok) throw new ApiError(res.status, `POST /api/push/subscriptions failed: ${res.status}`);
  return { kind: "on" };
}

export async function turnOffPush(): Promise<PushState> {
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (subscription) {
    await fetch(`${API_BASE_URL}/api/push/subscriptions?endpoint=${encodeURIComponent(subscription.endpoint)}`, {
      method: "DELETE",
      credentials: "include",
    });
    await subscription.unsubscribe();
  }
  return { kind: "off" };
}

/** 서버 공개키(base64url 문자열) → 브라우저가 원하는 바이트 배열 */
function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const base64 = (value + "=".repeat((4 - (value.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}
