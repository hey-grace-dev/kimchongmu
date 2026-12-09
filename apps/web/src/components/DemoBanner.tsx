"use client";

import { EyeIcon } from "lucide-react";
import { kakaoLoginUrl } from "@/lib/api";
import { useMe } from "@/lib/expenseQueries";

/**
 * "로그인 없이 둘러보기" 중일 때 화면 맨 위에 뜨는 얇은 띠.
 * 예시 여행이라는 것과 하루 뒤 사라진다는 것을 알리고, 내 여행을 만들 수 있게 카카오 로그인으로 잇는다.
 */
export function DemoBanner() {
  const { data: me } = useMe();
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
