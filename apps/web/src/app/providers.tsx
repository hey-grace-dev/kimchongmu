"use client";

import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

/**
 * 서버에서 받아 온 데이터(후보 목록 등)를 담아 두는 캐시(TanStack Query)를 앱 전체에 연결한다.
 * QueryClient를 useState로 한 번만 만든다: 모듈 전역에 두면 서버 렌더링 때 다른 사용자와 캐시가 섞일 수 있다.
 */
export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // 실패하면 한 번만 다시 시도한다 (기본 3번은 화면에 오류가 늦게 뜬다)
            retry: 1,
            // 받은 지 30초 안의 목록은 그대로 쓴다. 기본값(0)은 탭을 옮기거나 앱으로 돌아올 때마다 같은 목록을 다시 받아 느려진다.
            // 다른 사람이 바꾼 것은 실시간 이벤트가 바로 다시 받게 한다(invalidate는 이 값과 상관없이 새로 받는다)
            staleTime: 30_000,
            // 연결이 없어도 일단 요청한다. 기본값("online")은 오프라인이면 요청 자체를 멈추는데,
            // 그러면 서비스 워커가 저장해 둔 데이터를 돌려줄 기회가 없다.
            networkMode: "offlineFirst",
          },
          // 저장(추가·수정·삭제) 요청은 휴대폰이 "오프라인"으로 잡혀도 기다리지 않고 바로 보낸다.
          // 기본값("online")은 연결될 때까지 요청을 멈춰 둬서 버튼 스피너가 끝없이 돈다. 실패하면 바로 오류 안내가 뜨는 편이 낫다
          mutations: { networkMode: "always" },
        },
      }),
  );
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
