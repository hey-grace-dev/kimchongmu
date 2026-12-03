"use client";

import Link from "next/link";
import { PlusIcon } from "lucide-react";
import { useMe } from "@/lib/expenseQueries";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { KakaoLoginButton } from "@/components/KakaoLoginButton";
import { MyTrips } from "@/components/MyTrips";

/**
 * 첫 화면 가운데.
 * - 로그인 전: 카카오로 시작하기 버튼
 * - 로그인 후: 내 여행 목록 + 새 여행 만들기
 * 로그인 여부는 서버에 /api/me로 물어본 결과(useMe)를 쓴다. 위쪽 로그인 표시(UserBar)와 같은 값이다.
 */
export function HomeMain() {
  const { data: me, isPending } = useMe();

  if (isPending) {
    return (
      <div className="mt-auto pt-10" aria-busy="true" aria-label="불러오는 중">
        <Skeleton className="h-12 w-full rounded-md" />
      </div>
    );
  }

  if (!me) {
    return (
      <div className="mt-auto pt-10">
        <KakaoLoginButton next="/" />
      </div>
    );
  }

  return (
    <>
      <MyTrips />
      <div className="mt-auto pt-10">
        <Link href="/trips/new" className={buttonVariants({ size: "lg", className: "w-full" })}>
          <PlusIcon /> 새 여행 만들기
        </Link>
      </div>
    </>
  );
}
