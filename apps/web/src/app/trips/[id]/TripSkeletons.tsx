"use client";

import { usePathname } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * 여행 정보를 받기 전 화면(스켈레톤). 주소를 보고 그 화면과 같은 모양으로 회색 막대를 놓는다.
 * 실제 화면이 들어설 때 덜 흔들리고, 무엇이 나올지 미리 짐작할 수 있다.
 * 색은 회색 한 톤만 쓴다(실제 화면의 남색·파랑은 넣지 않는다). 모양·자리만 실제와 같게.
 * - 홈·예약: 머리(회색 판) + 둥근 흰 시트
 * - 일정: 위 지도 + 아래 시트(날짜 칩, 번호 카드)
 * - 정산·당일 모드·지도에서 찾기: 각 화면의 제목·목록 자리
 */
export function TripSkeleton() {
  const pathname = usePathname() ?? "";
  // /trips/123/itinerary/find → ["itinerary", "find"]
  const [section, sub] = pathname.split("/").slice(3);

  let body: React.ReactNode;
  if (section === "itinerary" && sub === "find") body = <ExploreSkeleton />;
  else if (section === "itinerary") body = <ItinerarySkeleton />;
  else if (section === "bookings") body = <BookingsSkeleton />;
  else if (section === "settlement") body = <SettlementSkeleton />;
  else if (section === "today") body = <TodaySkeleton />;
  else if (section === "explore") body = <ExploreSkeleton />;
  else body = <HomeSkeleton />;

  return (
    <div aria-busy="true" aria-label="여행 불러오는 중" className="flex flex-1 flex-col">
      {body}
    </div>
  );
}

/** 회색 머리 판 위의 막대 (판보다 밝게) */
function OnHero({ className }: { className?: string }) {
  return <Skeleton className={cn("bg-background/70", className)} />;
}

/** 머리 판 아래로 겹쳐 올라오는 흰 시트 */
function Sheet({ children }: { children: React.ReactNode }) {
  return <div className="relative z-10 -mx-5 -mt-8 flex flex-1 flex-col rounded-t-3xl bg-background px-5 pt-6">{children}</div>;
}

function HomeSkeleton() {
  return (
    <>
      <section className="relative -mx-5 -mt-6 bg-muted px-5 pt-7 pb-14">
        <OnHero className="h-4 w-40" />
        <OnHero className="mt-3 h-8 w-3/4" />
        <OnHero className="mt-3 h-7 w-20 rounded-full" />
        {/* 요약 박스는 실제와 같은 모양·이름으로, 숫자 자리만 막대 */}
        <div className="mt-5 grid grid-cols-4 gap-2">
          {["후보", "일정", "할 일", "정산"].map((label) => (
            <div key={label} className="flex h-[60px] flex-col items-center justify-center gap-1.5 rounded-2xl bg-background/40">
              <span className="text-[11px] text-muted-foreground">{label}</span>
              <OnHero className="h-4 w-8" />
            </div>
          ))}
        </div>
      </section>
      <Sheet>
        <Skeleton className="h-16 w-full rounded-2xl" />
        <Skeleton className="mt-8 h-6 w-32" />
        <div className="mt-4 flex flex-col gap-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-3 rounded-lg border border-border p-3">
              <Skeleton className="size-16 rounded-md" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-1/3" />
              </div>
            </div>
          ))}
        </div>
      </Sheet>
    </>
  );
}

function ItinerarySkeleton() {
  return (
    <>
      <section className="relative -mx-5 -mt-6 h-[320px] bg-muted">
        {/* 지도 위 제목 박스 자리: 흰 상자 + 회색 막대 */}
        <div className="absolute top-4 left-4 w-44 rounded-2xl bg-background px-3.5 py-2.5 shadow-sm">
          <Skeleton className="h-3 w-28" />
          <p className="mt-1 text-lg leading-tight font-extrabold text-muted-foreground">일정</p>
        </div>
        <Skeleton className="absolute bottom-10 left-3 h-10 w-28 rounded-full bg-background" />
      </section>
      <Sheet>
        <div className="flex gap-2">
          <Skeleton className="h-9 w-14 rounded-full" />
          <Skeleton className="h-9 w-32 rounded-full" />
          <Skeleton className="h-9 w-32 rounded-full" />
        </div>
        <div className="mt-5 flex items-center justify-between">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-9 w-24 rounded-full" />
        </div>
        <ItineraryListSkeleton />
      </Sheet>
    </>
  );
}

/** 일정 목록 자리: 번호 동그라미 + 이름·주소 카드 */
export function ItineraryListSkeleton() {
  return (
    <div className="mt-4 flex flex-col gap-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex items-center gap-3 rounded-2xl border border-border px-4 py-4">
          <Skeleton className="size-7 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3 w-1/4" />
          </div>
        </div>
      ))}
    </div>
  );
}

function BookingsSkeleton() {
  return (
    <>
      <section className="relative -mx-5 -mt-6 bg-muted px-5 pt-7 pb-14">
        <div className="flex items-start justify-between">
          <div>
            <OnHero className="h-7 w-32" />
            <OnHero className="mt-2 h-4 w-24" />
          </div>
          <OnHero className="h-8 w-16 rounded-full" />
        </div>
        <OnHero className="mt-5 h-12 w-full rounded-xl" />
        <OnHero className="mt-5 h-2 w-full rounded-full" />
      </section>
      <Sheet>
        <Skeleton className="h-4 w-20" />
        <div className="mt-3 flex flex-col gap-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-3 rounded-2xl border border-border p-3">
              <Skeleton className="size-10 rounded-xl" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-3 w-2/3" />
              </div>
              <Skeleton className="size-6 rounded-md" />
            </div>
          ))}
        </div>
      </Sheet>
    </>
  );
}

function SettlementSkeleton() {
  return (
    <>
      <div className="flex items-start justify-between">
        <div>
          <Skeleton className="h-8 w-20" />
          <Skeleton className="mt-2 h-4 w-28" />
        </div>
        <Skeleton className="h-8 w-24 rounded-lg" />
      </div>
      <Skeleton className="mt-6 h-28 w-full rounded-lg" />
      <Skeleton className="mt-6 h-3 w-12" />
      <div className="mt-2 flex flex-col gap-2">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-5 w-full" />
        ))}
      </div>
    </>
  );
}

function TodaySkeleton() {
  return (
    <>
      <Skeleton className="h-4 w-20" />
      <Skeleton className="mt-4 h-8 w-24" />
      <Skeleton className="mt-2 h-4 w-48" />
      <div className="mt-4 flex gap-2">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-8 w-20 rounded-full" />
        ))}
      </div>
      <div className="mt-5 flex flex-col gap-2">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-24 w-full rounded-lg" />
        ))}
      </div>
    </>
  );
}

function ExploreSkeleton() {
  return (
    <>
      <Skeleton className="h-4 w-16" />
      <Skeleton className="mt-3 h-8 w-40" />
      <Skeleton className="mt-4 h-10 w-full rounded-lg" />
      <Skeleton className="mt-3 h-[420px] w-full rounded-lg" />
    </>
  );
}
