"use client";

import type { QueryClient, QueryKey } from "@tanstack/react-query";

/**
 * 실시간 이벤트 등으로 목록을 다시 불러와야 할 때 쓴다.
 * 같은 목록을 바꾸는 내 요청(mutationKey가 같은 것)이 아직 진행 중이면 지금 불러오지 않는다.
 * 진행 중에 받은 목록은 서버가 아직 내 변경을 반영하기 전일 수 있어, 화면에 먼저 반영해 둔 값을 덮어써
 * 깜빡인다. 대신 그 요청이 끝날 때(settleAndRefresh) 한 번 불러온다.
 */
export function refreshUnlessMutating(qc: QueryClient, key: QueryKey) {
  if (qc.isMutating({ mutationKey: key }) > 0) return;
  void qc.invalidateQueries({ queryKey: key });
}

/**
 * mutation의 onSettled에 쓴다. 같은 목록을 바꾸는 요청 중 마지막 것이 끝날 때만 다시 불러온다.
 * (onSettled 시점에는 지금 끝난 요청도 아직 "진행 중" 하나로 센다 → 1이면 마지막)
 */
export function settleAndRefresh(qc: QueryClient, key: QueryKey) {
  if (qc.isMutating({ mutationKey: key }) === 1) void qc.invalidateQueries({ queryKey: key });
}
