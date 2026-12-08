"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { API_BASE_URL } from "@/lib/api";
import { bookingsKey } from "@/lib/bookingQueries";
import { checklistKey } from "@/lib/checklistQueries";
import { expensesKey, settlementKey } from "@/lib/expenseQueries";
import { itineraryKey } from "@/lib/itineraryQueries";
import { placesKey } from "@/lib/placeQueries";
import { refreshUnlessMutating } from "@/lib/queryUtils";
import { tripKey } from "@/lib/tripQueries";

/** 서버 realtime/TripEvent 와 같은 이름 → 다시 불러올 목록들 (지출이 바뀌면 정산 결과도 바뀌므로 둘 다) */
const EVENTS: Record<string, ((tripId: number) => readonly unknown[])[]> = {
  "place.created": [placesKey],
  "place.updated": [placesKey, itineraryKey], // 이모지를 바꾸면 일정 카드도 바뀐다
  "place.deleted": [placesKey],
  "itinerary.created": [itineraryKey],
  "itinerary.updated": [itineraryKey],
  "itinerary.deleted": [itineraryKey],
  "trip.updated": [tripKey],
  "booking.created": [bookingsKey],
  "booking.updated": [bookingsKey],
  "booking.deleted": [bookingsKey],
  "expense.created": [expensesKey, settlementKey],
  "expense.deleted": [expensesKey, settlementKey],
  "checklist.updated": [checklistKey],
};

// 배포·재시작은 보통 20~30초. 간격이 이보다 길면 서버가 살아난 뒤에도 한참 기다리게 된다
const MAX_RETRY_MS = 10_000;

/**
 * 여행 화면의 실시간 알림을 구독한다 (SSE, GET /api/trips/{id}/events).
 * 서버는 "무엇이 바뀌었는지"만 알려 주고, 받으면 목록을 다시 불러온다.
 *
 * - 연결이 열릴 때마다(처음 포함) 목록을 한 번 다시 불러온다.
 *   처음 목록을 받은 뒤 구독이 시작되기 전, 또는 끊겨 있던 동안의 변경을 놓치지 않기 위해서다.
 *   데이터가 같으면 화면은 다시 그려지지 않는다.
 * - 끊기면: 네트워크 문제는 브라우저가 알아서 다시 연결한다(서버가 알려 준 3초 뒤).
 *   서버가 오류(502, 401 등)로 답하면 브라우저는 포기하고 연결을 닫으므로, 그때는 직접
 *   1초, 2초, 4초 … 최대 10초 간격으로 다시 시도한다. 네트워크가 돌아오면(online) 바로 다시 연결한다.
 * - 탭이 안 보이면 연결을 닫고, 다시 보이면 새로 연결한다(→ 열리면서 한 번 새로고침).
 *   휴대폰 배터리와 서버 연결 수를 아끼고, 어차피 백그라운드 탭의 연결은 휴대폰이 끊어 버린다.
 */
export function useTripEvents(tripId: number) {
  const qc = useQueryClient();

  useEffect(() => {
    let source: EventSource | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let attempt = 0;
    // 처음 연결은 화면이 막 목록을 받아 온 직후라 다시 받지 않는다 (같은 요청이 두 번씩 나가 느려진다)
    let firstOpen = true;

    // 연결이 (다시) 열리면 놓친 것이 있을 수 있으니 이 여행의 목록을 모두 다시 불러온다
    const refreshAll = () => {
      for (const key of new Set(Object.values(EVENTS).flat())) refreshUnlessMutating(qc, key(tripId));
    };

    function connect() {
      disconnect();
      // withCredentials: API가 다른 주소(포트)라도 로그인 쿠키를 같이 보낸다
      const es = new EventSource(`${API_BASE_URL}/api/trips/${tripId}/events`, { withCredentials: true });
      source = es;
      es.onopen = () => {
        attempt = 0;
        // 다시 연결(끊김·화면 복귀)일 때만 놓친 것을 다시 받는다
        if (!firstOpen) refreshAll();
        firstOpen = false;
      };
      for (const [type, keys] of Object.entries(EVENTS)) {
        es.addEventListener(type, () => keys.forEach((key) => refreshUnlessMutating(qc, key(tripId))));
      }
      es.onerror = () => {
        // CONNECTING이면 브라우저가 다시 연결하는 중이라 둔다. CLOSED면 브라우저가 포기한 것.
        if (es.readyState === EventSource.CLOSED) scheduleReconnect();
      };
    }

    function scheduleReconnect() {
      disconnect();
      // 서버가 다시 떴을 때 모두가 같은 순간에 몰리지 않도록 조금씩 흩는다(jitter)
      const delay = Math.min(MAX_RETRY_MS, 1000 * 2 ** attempt) * (0.75 + Math.random() * 0.5);
      attempt += 1;
      retryTimer = setTimeout(connect, delay);
    }

    function disconnect() {
      clearTimeout(retryTimer);
      source?.close();
      source = null;
    }

    // 휴대폰이 와이파이↔LTE를 바꾸는 등 네트워크가 돌아오면 기다리지 않고 바로 연결
    function onOnline() {
      if (document.visibilityState !== "visible" || source?.readyState === EventSource.OPEN) return;
      attempt = 0;
      connect();
    }

    function onVisibilityChange() {
      if (document.visibilityState === "visible") {
        attempt = 0;
        connect();
      } else {
        disconnect();
      }
    }

    if (document.visibilityState === "visible") connect();
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("online", onOnline);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("online", onOnline);
      disconnect();
    };
  }, [qc, tripId]);
}
