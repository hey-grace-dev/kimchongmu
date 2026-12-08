"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeftIcon, MapPinIcon, UsersIcon } from "lucide-react";
import { fetchMemories, fetchMyTrips, type MemoryStop, type TripSummary } from "@/lib/api";
import { useMe } from "@/lib/expenseQueries";
import { daysUntil, formatDateRangeShort, todayIso, tripTiming } from "@/lib/format";
import { placeEmojiOf } from "@/lib/places";
import { Character } from "@/components/brand/Brand";
import { CoverBackdrop } from "@/components/CoverBackdrop";
import { KakaoLoginButton } from "@/components/KakaoLoginButton";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** 카드에 이모지로 보여 줄 다녀온 곳 수. 넘치면 "외 n곳" */
const SHOWN_STOPS = 10;

/**
 * 지난 여행 (추억 모아 보기).
 * 끝난 여행을 최근 것부터 연도별로 모아, 표지 사진(없으면 남색)과 다녀온 곳을 보여 준다.
 * 카드를 누르면 그 여행 화면으로 들어가 일정·사진(바우처)·정산 기록을 다시 볼 수 있다.
 */
export function PastTrips() {
  const { data: me, isPending } = useMe();
  const { data: trips } = useQuery({ queryKey: ["my-trips"], queryFn: fetchMyTrips, enabled: !!me, retry: false });
  const { data: memories } = useQuery({ queryKey: ["my-trips", "memories"], queryFn: fetchMemories, enabled: !!me, retry: false });

  // 오늘 날짜는 목록을 받은 뒤(브라우저에서)만 읽는다. 미리 그리는(prerender) 단계에서 읽으면 날짜가 굳어 버린다
  const today = trips ? todayIso() : "";
  const past = (trips ?? [])
    .filter((t) => tripTiming(t, today).kind === "past")
    .sort((a, b) => (b.startDate ?? "").localeCompare(a.startDate ?? ""));
  const stopsOf = (id: number) => (memories ?? []).find((m) => m.tripId === id)?.stops.filter((s) => s.isPlace) ?? [];
  const placeTotal = past.reduce((sum, t) => sum + stopsOf(t.id).length, 0);
  const years = [...new Set(past.map((t) => t.startDate!.slice(0, 4)))];

  return (
    <>
      {/* 머리: 화면 폭 가득 남색 */}
      <section className="relative -mx-5 -mt-6 overflow-hidden bg-hero px-5 pt-5 pb-12 text-on-hero">
        <Link
          href="/"
          aria-label="홈으로"
          className="inline-flex size-10 items-center justify-center rounded-full bg-white/15 text-on-hero backdrop-blur-sm transition-colors hover:bg-white/25"
        >
          <ChevronLeftIcon className="size-6" />
        </Link>
        <Character onDark className="pointer-events-none absolute top-10 right-5 w-[64px] -rotate-3" />
        <h1 className="mt-4 text-[26px] leading-tight font-extrabold">지난 여행</h1>
        <p className="mt-1 text-sm text-on-hero/75">
          {trips && past.length > 0 ? `함께한 여행 ${past.length}번 · 다녀온 곳 ${placeTotal}곳` : "함께 다녀온 여행을 다시 꺼내 봐요"}
        </p>
      </section>

      <div className="relative z-10 -mx-5 -mt-6 flex flex-1 flex-col rounded-t-3xl bg-background px-5 pt-6">
        {isPending || (me && !trips) ? (
          <div className="flex flex-col gap-4" aria-busy="true" aria-label="불러오는 중">
            <Skeleton className="h-56 w-full rounded-3xl" />
            <Skeleton className="h-56 w-full rounded-3xl" />
          </div>
        ) : !me ? (
          <div className="mt-6">
            <p className="mb-4 text-center text-sm text-text-muted">로그인하면 지난 여행을 볼 수 있어요</p>
            <KakaoLoginButton next="/past" />
          </div>
        ) : past.length === 0 ? (
          <div className="mt-10 flex flex-col items-center text-center">
            <Character className="w-24" />
            <p className="mt-4 font-semibold">아직 다녀온 여행이 없어요</p>
            <p className="mt-1 text-sm text-text-muted">여행이 끝나면 여기에 모아 둘게요</p>
          </div>
        ) : (
          years.map((year) => (
            <section key={year} aria-labelledby={`year-${year}`} className="mb-6">
              <h2 id={`year-${year}`} className="text-sm font-bold text-text-muted">
                {year}년
              </h2>
              <ul className="mt-3 flex flex-col gap-4">
                {past
                  .filter((t) => t.startDate!.startsWith(year))
                  .map((t) => (
                    <li key={t.id}>
                      <MemoryCard trip={t} stops={memories ? stopsOf(t.id) : null} />
                    </li>
                  ))}
              </ul>
            </section>
          ))
        )}
      </div>
    </>
  );
}

/** 지난 여행 한 장: 위는 표지(사진 또는 남색), 아래는 다녀온 곳 이모지 */
function MemoryCard({ trip, stops }: { trip: TripSummary; stops: MemoryStop[] | null }) {
  const nights = trip.startDate && trip.endDate ? daysUntil(trip.startDate, trip.endDate) : 0;
  const length = nights === 0 ? "당일치기" : `${nights}박 ${nights + 1}일`;
  return (
    <Link
      href={`/trips/${trip.id}`}
      className="block overflow-hidden rounded-3xl border border-border bg-card shadow-sm transition-shadow hover:shadow-md"
    >
      <div className={cn("relative flex h-36 flex-col justify-end px-4 pb-3.5 text-on-hero", trip.coverUrl ? "bg-black" : "bg-hero")}>
        <CoverBackdrop url={trip.coverUrl} />
        {trip.coverUrl ? null : <Character onDark className="pointer-events-none absolute top-4 right-4 w-[52px] rotate-3 opacity-90" />}
        <p className="relative text-xs text-on-hero/80">
          {formatDateRangeShort(trip.startDate, trip.endDate, 0)} · {length}
        </p>
        <h3 className="relative truncate text-xl font-extrabold">{trip.title}</h3>
      </div>
      <div className="px-4 py-3.5">
        <p className="flex items-center gap-3 text-xs text-text-muted">
          {trip.city ? (
            <span className="inline-flex items-center gap-1">
              <MapPinIcon className="size-3.5" /> {trip.city}
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1">
            <UsersIcon className="size-3.5" /> {trip.memberCount}명
          </span>
          {stops ? <span>다녀온 곳 {stops.length}곳</span> : null}
        </p>
        {stops === null ? (
          <Skeleton className="mt-3 h-8 w-2/3 rounded-full" />
        ) : stops.length === 0 ? (
          <p className="mt-2 text-sm text-text-muted">일정에 넣은 장소가 없어요</p>
        ) : (
          <ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label="다녀온 곳">
            {stops.slice(0, SHOWN_STOPS).map((s, i) => (
              <li key={i} className="inline-flex max-w-full items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-semibold">
                <span aria-hidden>{placeEmojiOf(s)}</span>
                <span className="truncate">{s.name}</span>
              </li>
            ))}
            {stops.length > SHOWN_STOPS ? (
              <li className="rounded-full px-2 py-1 text-xs text-text-muted">외 {stops.length - SHOWN_STOPS}곳</li>
            ) : null}
          </ul>
        )}
      </div>
    </Link>
  );
}
