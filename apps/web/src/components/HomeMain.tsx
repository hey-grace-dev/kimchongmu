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
 * - 로그인 전: 소개 + 카카오로 시작하기 버튼
 * - 로그인 후: 가장 빠른 여행 D-day + 내 여행 목록 + 지난 여행 + 새 여행 만들기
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
      <>
        <h1 className="mt-8 text-3xl leading-tight font-bold break-keep">
          단체 여행,
          <br />
          카톡 링크 하나로 정리
        </h1>
        <p className="mt-3 text-text-muted">앱 설치 없이 친구들이 들어와 투표하고, 총무는 남은 일만 챙기면 돼요.</p>
        <div className="mt-auto pt-10">
          <KakaoLoginButton next="/" />
        </div>
      </>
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
