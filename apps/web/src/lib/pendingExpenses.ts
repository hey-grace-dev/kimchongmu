"use client";

import { useSyncExternalStore } from "react";
import type { QueryClient } from "@tanstack/react-query";
import { ApiError, createExpense, type CreateExpenseInput } from "@/lib/api";

/**
 * 인터넷이 끊겼을 때 기록한 지출을 휴대폰에 모아 두었다가, 연결되면 자동으로 보낸다.
 * 해외에서 데이터가 끊긴 채 계산하는 일이 많아서, "기록하지 못했어요"로 입력을 버리지 않게 한다.
 *
 * - 저장: localStorage (앱을 닫았다 열어도 남는다)
 * - 보내기: 앱을 열 때, 연결이 돌아올 때(online), 화면으로 돌아올 때 (flushPendingExpenses)
 * - 서버가 거절(4xx)하면 다시 보내도 같으므로 버리고 알린다. 연결 문제면 남겨 두고 다음에 다시
 * - 두 번 보내지지 않게 한 번에 하나씩, 보내는 중에는 다시 시작하지 않는다
 */
export type PendingExpense = { id: string; tripId: number; input: CreateExpenseInput; createdAt: number };

const KEY = "kc-pending-expenses";
const EVENT = "kc-pending-expenses";

function read(): PendingExpense[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

function write(list: PendingExpense[]) {
  localStorage.setItem(KEY, JSON.stringify(list));
  window.dispatchEvent(new Event(EVENT));
}

/** 연결 문제로 실패했나 (서버가 답을 준 거절과 구분) */
export function isNetworkError(error: unknown) {
  return !(error instanceof ApiError) && (error instanceof TypeError || !navigator.onLine);
}

export function enqueueExpense(tripId: number, input: CreateExpenseInput) {
  write([...read(), { id: crypto.randomUUID(), tripId, input, createdAt: Date.now() }]);
}

let flushing = false;

/** 모아 둔 지출을 보낸다. 보낸 여행의 지출·정산을 다시 불러오게 한다. 돌려주는 값: [보낸 수, 거절된 수] */
export async function flushPendingExpenses(qc: QueryClient): Promise<[number, number]> {
  if (flushing || !navigator.onLine) return [0, 0];
  flushing = true;
  let sent = 0;
  let rejected = 0;
  try {
    for (const item of read()) {
      try {
        await createExpense(item.tripId, item.input);
        sent++;
      } catch (e) {
        if (isNetworkError(e)) break; // 아직 연결이 불안정하면 다음에 다시
        rejected++; // 그 사이 여행에서 나갔거나 멤버가 바뀐 경우 등
      }
      write(read().filter((x) => x.id !== item.id));
      void qc.invalidateQueries({ queryKey: ["trips", item.tripId, "expenses"] });
      void qc.invalidateQueries({ queryKey: ["trips", item.tripId, "settlement"] });
    }
  } finally {
    flushing = false;
  }
  return [sent, rejected];
}

const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
};
let cache: { raw: string | null; list: PendingExpense[] } = { raw: null, list: [] };
function snapshot() {
  const raw = localStorage.getItem(KEY);
  if (raw !== cache.raw) cache = { raw, list: read() };
  return cache.list;
}
const EMPTY: PendingExpense[] = [];

/** 이 여행에서 아직 보내지 못한 지출 */
export function usePendingExpenses(tripId: number): PendingExpense[] {
  const all = useSyncExternalStore(subscribe, snapshot, () => EMPTY);
  return all.filter((p) => p.tripId === tripId);
}
