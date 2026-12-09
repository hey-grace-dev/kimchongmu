"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { PlusIcon } from "lucide-react";
import { useMe } from "@/lib/expenseQueries";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { DemoButton } from "@/components/DemoButton";
import { KakaoLoginButton } from "@/components/KakaoLoginButton";
import { MyTrips } from "@/components/MyTrips";
import { NotificationToggle } from "@/components/NotificationToggle";
import { ServerWakingNotice } from "@/components/ServerWakingNotice";

/**
 * 소개 페이지 본문(화면 미리보기 슬라이드 포함)은 따로 불러온다.
 * 로그인한 사람은 보지 않으니 슬라이드 코드(embla)를 받지 않는다. 서버 렌더링은 그대로라 검색·미리보기에는 보인다.
 */
const LandingIntro = dynamic(() => import("@/components/LandingIntro").then((m) => m.LandingIntro));

/**
 * 첫 화면 가운데.
 * - 로그인 전: 소개 페이지 (시작 버튼 → 이렇게 써요 → 화면 미리보기 → 총무 기능 → 질문 → 시작 버튼)
 * - 로그인 후: 가장 빠른 여행 D-day + 내 여행 목록 + 지난 여행 + 알림 받기 + 새 여행 만들기
 * 로그인 여부는 서버에 /api/me로 물어본 결과(useMe)를 쓴다. 위쪽 로그인 표시(UserBar)와 같은 값이다.
 * 로그인 쿠키가 없으면(SessionHint) 묻지 않고 바로 소개 페이지를 그린다.
 */
export function HomeMain() {
  const { data: me, isPending } = useMe();

  if (isPending) {
    return (
      <div className="mt-auto pt-10" aria-busy="true" aria-label="불러오는 중">
        <Skeleton className="h-12 w-full rounded-md" />
        <ServerWakingNotice />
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
        <p className="mt-3 text-text-muted break-keep">앱 설치 없이 친구들이 들어와 투표하고, 총무는 남은 일만 챙기면 돼요.</p>
        <StartButtons className="mt-8" />
        <LandingIntro />
        <StartButtons className="mt-14" />
      </>
    );
  }

  return (
    <>
      <MyTrips />
      {/* 알림은 이 기기에서 켠다 (지원 안 하는 브라우저에선 보이지 않는다) */}
      <NotificationToggle className="mt-6" />
      <div className="mt-auto pt-10">
        <Link href="/trips/new" className={buttonVariants({ size: "lg", className: "w-full" })}>
          <PlusIcon /> 새 여행 만들기
        </Link>
      </div>
    </>
  );
}

/** 시작 버튼 두 개: 카카오로 시작하기 + 로그인 없이 둘러보기 */
function StartButtons({ className }: { className?: string }) {
  return (
    <div className={`flex flex-col gap-2 ${className ?? ""}`}>
      <KakaoLoginButton next="/" />
      <DemoButton className="h-12 w-full text-base" />
    </div>
  );
}
