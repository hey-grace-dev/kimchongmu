"use client";

import { createContext, useContext, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { fetchMyTrips } from "@/lib/api";

/**
 * 로그인 쿠키가 "있는지"만 웹 서버가 알려 주는 힌트. (누구인지는 여전히 API에 묻는다)
 *
 * 왜 필요한가: API 서버(Render 무료)는 쉬면 잠들고, 깨는 데 1분 가까이 걸린다.
 * 예전에는 첫 화면이 "로그인했나?"를 API에 물어본 뒤에야 내용을 그려서,
 * 로그인하지 않은 첫 방문자도 소개 페이지 대신 빈 화면을 그만큼 기다렸다.
 * - false: 쿠키가 없다 → 로그인 안 한 것이 확실하니 API에 묻지 않고 바로 소개 페이지를 그린다
 * - true: 쿠키가 있다 → 로그인 확인과 내 여행 목록을 동시에 요청해 기다리는 시간을 한 번으로 줄인다
 * - undefined: 힌트 없음(첫 화면이 아닌 곳) → 예전처럼 API에 묻는다
 */
const SessionHintContext = createContext<boolean | undefined>(undefined);

export function useSessionHint() {
  return useContext(SessionHintContext);
}

export function SessionHintProvider({ hasSession, children }: { hasSession: boolean; children: React.ReactNode }) {
  const qc = useQueryClient();
  useEffect(() => {
    // 로그인 확인(/api/auth/session)이 끝나길 기다리지 않고 내 여행 목록도 같이 요청한다
    if (hasSession) void qc.prefetchQuery({ queryKey: ["my-trips"], queryFn: fetchMyTrips, retry: false });
  }, [hasSession, qc]);
  return <SessionHintContext.Provider value={hasSession}>{children}</SessionHintContext.Provider>;
}
