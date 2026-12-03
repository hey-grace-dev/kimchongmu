import { ApiStatus } from "@/components/ApiStatus";
import Link from "next/link";
import { PlusIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { MyTrips } from "@/components/MyTrips";
import { UserBar } from "@/components/UserBar";
import { Character, Wordmark } from "@/components/brand/Brand";

const steps = [
  { title: "후보 모으기", body: "가고 싶은 곳을 다 같이 올리고 투표해요." },
  { title: "결정하고 일정으로", body: "총무가 확정하면 날짜별 일정으로 넘어가요." },
  { title: "예약은 나눠서", body: "누가 뭘 예약했는지, 바우처까지 한곳에." },
  { title: "끝나면 정산", body: "통화가 달라도 최소 송금으로 깔끔하게." },
];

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
      {/* 설명 옆에 깃발 든 캐릭터. 제목은 한 줄을 다 쓰게 두고(좁은 휴대폰에서 줄이 안 깨지게) 설명 옆에 놓는다 */}
      <div className="mt-3 flex items-center gap-3">
        <p className="flex-1 text-text-muted">앱 설치 없이 친구들이 들어와 투표하고, 총무는 남은 일만 챙기면 돼요.</p>
        <Character className="w-24 shrink-0" priority />
      </div>

      <ol className="mt-8 flex flex-col gap-3">
        {steps.map((s, i) => (
          <li key={s.title} className="flex gap-3 rounded-lg border border-border bg-surface p-4">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-bold text-primary">
              {i + 1}
            </span>
            <div>
              <p className="font-semibold">{s.title}</p>
              <p className="text-sm text-text-muted">{s.body}</p>
            </div>
          </li>
        ))}
      </ol>

      <MyTrips />

      <div className="mt-auto flex flex-col items-center gap-3 pt-10">
        <Link href="/trips/new" className={buttonVariants({ size: "lg", className: "w-full" })}>
          <PlusIcon /> 새 여행 만들기
        </Link>
        {/* 웹과 API가 연결됐는지 보는 개발용 배지. 배포된 사이트(production)에서는 보이지 않는다 */}
        {process.env.NODE_ENV !== "production" ? <ApiStatus /> : null}
        <Link href="/privacy" className="text-xs text-muted-foreground underline">
          개인정보 처리방침
        </Link>
      </div>
    </main>
  );
}
