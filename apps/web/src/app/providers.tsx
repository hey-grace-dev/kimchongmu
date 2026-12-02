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
            // 연결이 없어도 일단 요청한다. 기본값("online")은 오프라인이면 요청 자체를 멈추는데,
            // 그러면 서비스 워커가 저장해 둔 데이터를 돌려줄 기회가 없다.
            networkMode: "offlineFirst",
          },
        },
      }),
  );
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
