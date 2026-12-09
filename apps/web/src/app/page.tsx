import { Suspense } from "react";
import { cookies } from "next/headers";
import { ApiStatus } from "@/components/ApiStatus";
import Link from "next/link";
import { SessionHintProvider } from "@/components/SessionHint";
import { Skeleton } from "@/components/ui/skeleton";
import { HomeMain } from "@/components/HomeMain";
import { UserBar } from "@/components/UserBar";
import { Wordmark } from "@/components/brand/Brand";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 pt-6 pb-[calc(2rem+env(safe-area-inset-bottom))]">
      {/* 로그인 쿠키를 읽어야 해서 요청마다 그린다. 그동안은 같은 모양의 빈 상자 */}
      <Suspense fallback={<HomeFallback />}>
        <HomeBody />
      </Suspense>

      <div className="mt-4 flex flex-col items-center gap-3">
        {/* 사용법은 로그인 전 소개 페이지(LandingIntro)가 대신한다 */}
        <Link href="/privacy" className="text-xs text-muted-foreground underline">
          개인정보 처리방침
        </Link>
        {/* 웹과 API가 연결됐는지 보는 개발용 배지. 배포된 사이트(production)에서는 보이지 않는다 */}
        {process.env.NODE_ENV !== "production" ? <ApiStatus /> : null}
      </div>
    </main>
  );
}

/** 로그인 쿠키가 있는지만 보고 힌트를 넘긴다 (쿠키 값은 httpOnly 그대로 두고 읽지 않는다) */
async function HomeBody() {
  const hasSession = (await cookies()).has("kc_session");
  return (
    <SessionHintProvider hasSession={hasSession}>
      {/* 맨 위: 왼쪽 글자 로고, 오른쪽 로그인 상태 */}
      <div className="flex items-center justify-between gap-3">
        <Wordmark className="h-7" priority />
        <UserBar />
      </div>
      {/* 로그인 전: 소개 페이지 + 카카오 로그인·둘러보기 버튼 / 로그인 후: 가장 빠른 여행 D-day + 내 여행 목록 + 새 여행 만들기 */}
      <HomeMain />
    </SessionHintProvider>
  );
}

function HomeFallback() {
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <Wordmark className="h-7" priority />
        <Skeleton className="h-4 w-16" />
      </div>
      <div className="mt-auto pt-10" aria-busy="true" aria-label="불러오는 중">
        <Skeleton className="h-12 w-full rounded-md" />
      </div>
    </>
  );
}
