import { ApiStatus } from "@/components/ApiStatus";
import Link from "next/link";
import { HomeMain } from "@/components/HomeMain";
import { HowToGuide } from "@/components/HowToGuide";
import { UserBar } from "@/components/UserBar";
import { Wordmark } from "@/components/brand/Brand";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 pt-6 pb-[calc(2rem+env(safe-area-inset-bottom))]">
      {/* 맨 위: 왼쪽 글자 로고, 오른쪽 로그인 상태 */}
      <div className="flex items-center justify-between gap-3">
        <Wordmark className="h-7" priority />
        <UserBar />
      </div>
      <h1 className="mt-8 text-3xl leading-tight font-bold break-keep">
        단체 여행,
        <br />
        카톡 링크 하나로 정리
      </h1>
      <p className="mt-3 text-text-muted">앱 설치 없이 친구들이 들어와 투표하고, 총무는 남은 일만 챙기면 돼요.</p>

      {/* 로그인 전: 카카오 로그인 버튼 / 로그인 후: 내 여행 목록 + 새 여행 만들기 */}
      <HomeMain />

      <div className="mt-4 flex flex-col items-center gap-3">
        {/* 사용법·개인정보 처리방침은 한 줄로. 처음 오면 사용법 팝업이 한 번 뜨고, 이 버튼으로 다시 볼 수 있다 */}
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <HowToGuide />
          <span aria-hidden>·</span>
          <Link href="/privacy" className="underline">
            개인정보 처리방침
          </Link>
        </div>
        {/* 웹과 API가 연결됐는지 보는 개발용 배지. 배포된 사이트(production)에서는 보이지 않는다 */}
        {process.env.NODE_ENV !== "production" ? <ApiStatus /> : null}
      </div>
    </main>
  );
}
