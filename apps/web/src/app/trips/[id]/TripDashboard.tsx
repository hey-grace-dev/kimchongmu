"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { BellRingIcon, ChevronRightIcon } from "lucide-react";
import { useBookings } from "@/lib/bookingQueries";
import { useMe, useSettlement } from "@/lib/expenseQueries";
import { daysBetween, todayIso } from "@/lib/format";
import { useItinerary } from "@/lib/itineraryQueries";
import { formatMoney } from "@/lib/money";
import { usePlaces } from "@/lib/placeQueries";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Character } from "@/components/brand/Brand";
import { CoverBackdrop } from "@/components/CoverBackdrop";
import { CoverPicker } from "./CoverPicker";
import { useCurrentTrip } from "./TripContext";

/** "여행까지 D-12" / "여행 중 2일차" / "여행이 끝났어요" */
function tripCountdown(start: string | null, end: string | null, today: string): string | null {
  if (!start || !end) return null;
  if (today < start) return `여행까지 D-${daysBetween(today, start).length - 1}`;
  if (today > end) return "여행이 끝났어요";
  return `여행 중 ${daysBetween(start, today).length}일차`;
}

/** 머리 띠의 숫자 네 칸 */
type Stat = { href: string; label: string; value: string; alert?: boolean };

/**
 * 여행 첫 화면의 숫자들 (기획서: 총무를 위한 대시보드, 남은 일이 한눈에).
 * 각 탭이 이미 불러오는 목록을 그대로 쓰므로, 탭을 옮겨도 다시 불러오지 않고 실시간으로 같이 바뀐다.
 * 아직 불러오는 중이면 null.
 */
function useTripSummary() {
  const trip = useCurrentTrip();
  const { data: places } = usePlaces(trip.id);
  const { data: items } = useItinerary(trip.id);
  const { data: bookings } = useBookings(trip.id);
  const { data: settlement } = useSettlement(trip.id);
  const { data: me } = useMe();
  const today = todayIso();
  const countdown = tripCountdown(trip.startDate, trip.endDate, today);
  if (!places || !items || !bookings || !settlement) return { countdown, stats: null, next: null };

  const candidates = places.filter((p) => p.status === "candidate");
  const notVoted = candidates.filter((p) => !p.votedByMe).length;
  const confirmed = places.filter((p) => p.status === "confirmed");
  const scheduled = new Set(items.flatMap((i) => (i.place ? [i.place.id] : [])));
  const unscheduled = confirmed.filter((p) => !scheduled.has(p.id)).length;
  const todo = bookings.filter((b) => b.status === "todo");
  const overdue = todo.filter((b) => b.dueDate && b.dueDate < today).length;
  const mine = todo.filter((b) => b.assignedToMe).length;
  const myNet = me ? settlement.balances.find((b) => b.person.id === me.id)?.net : undefined;
  const base = `/trips/${trip.id}`;

  const stats: Stat[] = [
    { href: `${base}#vote`, label: "후보", value: `${candidates.length}곳` },
    { href: `${base}/itinerary`, label: "일정", value: `${items.length}개` },
    { href: `${base}/bookings`, label: "할 일", value: bookings.length > 0 && todo.length === 0 ? "완료" : `${todo.length}개`, alert: overdue > 0 },
    {
      href: `${base}/settlement`,
      // 내가 받을 돈·낼 돈이 있으면 그걸, 없으면 함께 쓴 돈
      label: myNet === undefined || myNet === 0 ? "정산" : myNet > 0 ? "받을 돈" : "낼 돈",
      value: formatMoney(myNet === undefined || myNet === 0 ? settlement.totalSpent : Math.abs(myNet), settlement.baseCurrency),
    },
  ];

  // 지금 가장 먼저 할 일 하나 (급한 순서)
  const next: { text: string; href: string } | null =
    overdue > 0
      ? { text: `마감 지난 예약 ${overdue}개를 확인해 주세요`, href: `${base}/bookings` }
      : mine > 0
        ? { text: `내가 맡은 예약 ${mine}개가 남았어요`, href: `${base}/bookings` }
        : notVoted > 0
          ? { text: `아직 투표 안 한 후보가 ${notVoted}곳 있어요`, href: `${base}#vote` }
          : unscheduled > 0
            ? { text: `확정 장소 ${unscheduled}곳을 일정에 넣어 주세요`, href: `${base}/itinerary` }
            : null;
  return { countdown, stats, next };
}

/** 같은 화면 안(#places)으로 가는 링크는 주소가 이미 #places면 다시 눌러도 움직이지 않는다 → 직접 스크롤 */
function scrollToHash(e: React.MouseEvent<HTMLAnchorElement>, href: string) {
  const hash = href.split("#")[1];
  // 투표 목록이 없으면(후보 0곳) 장소 영역 맨 위로
  const target = hash ? (document.getElementById(hash) ?? document.getElementById("places")) : null;
  if (!target) return;
  e.preventDefault();
  target.scrollIntoView({ block: "start" });
  history.replaceState(null, "", `#${hash}`);
}

/**
 * 여행 첫 화면 머리: 화면 폭 가득 남색 띠 (시안 1).
 * 왼쪽 위 목적지·기간, 큰 제목, D-day, 아래 숫자 네 칸(누르면 그 탭으로). 오른쪽에 김총무 캐릭터.
 * 아래 흰 시트가 둥글게 겹쳐 올라오도록 아래 여백을 넉넉히 둔다 (TripHome).
 */
export function TripHero({ facts, title }: { facts: ReactNode; title: string }) {
  const { countdown, stats } = useTripSummary();
  const trip = useCurrentTrip();
  const isOrganizer = trip.myRole === "organizer";
  return (
    <section
      aria-labelledby="trip-title"
      // 레이아웃의 바깥 여백(px-5, pt-6)을 넘어 화면 끝까지 칠한다
      className={cn("relative -mx-5 -mt-6 overflow-hidden px-5 pt-7 pb-14 text-on-hero", trip.coverUrl ? "bg-black" : "bg-hero")}
    >
      {/* 표지 사진이 있으면 남색 위에 깔린다. 없으면 기본 남색 */}
      <CoverBackdrop url={trip.coverUrl} />
      <Character onDark priority className="pointer-events-none absolute top-6 right-4 w-[72px] -rotate-3" />
      <div className="relative pr-20 text-sm text-on-hero/75">{facts}</div>
      <h1 id="trip-title" className="relative mt-1 pr-20 text-[26px] leading-tight font-extrabold break-keep">
        {title}
      </h1>
      {countdown || isOrganizer ? (
        <div className="relative mt-3 flex items-center justify-between gap-2">
          {countdown ? (
            <span className="inline-flex rounded-full bg-point px-3 py-1 text-sm font-extrabold text-white">{countdown}</span>
          ) : (
            <span />
          )}
          {isOrganizer ? <CoverPicker /> : null}
        </div>
      ) : null}

      {stats ? (
        <ul className="relative mt-5 grid grid-cols-4 gap-2" aria-label="한눈에 보기">
          {stats.map((s) => (
            <li key={s.label}>
              <Link
                href={s.href}
                onClick={(e) => scrollToHash(e, s.href)}
                className={cn(
                  "relative flex flex-col items-center rounded-2xl px-1 py-2.5 text-center transition-colors",
                  // 표지 사진 위에서는 어두운 박스 + 옅은 테두리로 사진과 구분되게, 남색 위에서는 예전처럼 흰색 10%
                  trip.coverUrl ? "bg-black/35 ring-1 ring-white/15 backdrop-blur-sm" : "bg-white/10 hover:bg-white/15",
                )}
              >
                <span className="text-[11px] text-on-hero/70">{s.label}</span>
                <span className="mt-0.5 max-w-full truncate text-[15px] font-extrabold tabular-nums">{s.value}</span>
                {s.alert ? <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-point" aria-label="마감 지난 일 있음" /> : null}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Skeleton className="relative mt-5 h-[60px] w-full rounded-2xl bg-white/10" aria-label="한눈에 보기 불러오는 중" />
      )}
    </section>
  );
}

/** 흰 시트 맨 위의 "지금 할 일" 한 줄 (가장 급한 것 하나만). 없으면 아무것도 안 그린다 */
export function NextTodo() {
  const { next } = useTripSummary();
  if (!next) return null;
  return (
    <Link
      href={next.href}
      onClick={(e) => scrollToHash(e, next.href)}
      className="flex items-center gap-3 rounded-2xl bg-point-soft px-4 py-3.5 transition-opacity hover:opacity-90"
    >
      <BellRingIcon className="size-5 shrink-0 text-point-strong" />
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-semibold text-point-strong">지금 할 일</span>
        <span className="block font-bold break-keep text-foreground">{next.text}</span>
      </span>
      <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
    </Link>
  );
}
