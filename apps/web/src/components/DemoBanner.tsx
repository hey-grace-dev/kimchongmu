"use client";

import { useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { EyeIcon } from "lucide-react";
import { kakaoLoginUrl, type Me } from "@/lib/api";

/**
 * "로그인 없이 둘러보기" 중일 때 화면 맨 위에 뜨는 얇은 띠.
 * 예시 여행이라는 것과 하루 뒤 사라진다는 것을 알리고, 내 여행을 만들 수 있게 카카오 로그인으로 잇는다.
 */
export function DemoBanner() {
  const me = useCachedMe();
  if (!me?.demo) return null;
  return (
    <div className="bg-point text-white">
      <div className="mx-auto flex w-full max-w-md items-center gap-2 px-5 py-2 text-xs font-semibold">
        <EyeIcon className="size-4 shrink-0" />
        <span className="min-w-0 flex-1">예시 여행을 둘러보는 중이에요 · 하루 뒤 사라져요</span>
        <a href={kakaoLoginUrl("/")} className="shrink-0 rounded-full bg-white/20 px-2.5 py-1 underline-offset-2 hover:underline">
          내 여행 만들기
        </a>
      </div>
    </div>
  );
}

/**
 * 다른 화면이 이미 받아 둔 "나"를 보기만 한다 (직접 요청하지 않는다).
 * 배너는 모든 화면보다 먼저 그려지는데, 여기서 useMe로 요청을 먼저 만들면
 * 첫 화면의 "로그인 쿠키 없음" 힌트(SessionHint)가 적용되지 않아 API가 깰 때까지 빈 화면이 된다.
 */
function useCachedMe(): Me | null | undefined {
  const qc = useQueryClient();
  const cache = qc.getQueryCache();
  const read = () => qc.getQueryData<Me | null>(["me"]);
  return useSyncExternalStore(cache.subscribe.bind(cache), read, () => undefined);
}
