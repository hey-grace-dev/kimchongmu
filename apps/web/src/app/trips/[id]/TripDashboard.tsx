"use client";

import Link from "next/link";
import { BellRingIcon, CalendarDaysIcon, ChevronRightIcon, ClipboardCheckIcon, HeartIcon, WalletIcon, type LucideIcon } from "lucide-react";
import { useBookings } from "@/lib/bookingQueries";
import { todayIso } from "@/lib/bookings";
import { useMe, useSettlement } from "@/lib/expenseQueries";
import { daysBetween } from "@/lib/format";
import { useItinerary } from "@/lib/itineraryQueries";
import { formatMoney } from "@/lib/money";
import { usePlaces } from "@/lib/placeQueries";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentTrip } from "./TripContext";

/** "여행까지 D-12" / "여행 중 2일차" / "여행이 끝났어요" */
function tripCountdown(start: string | null, end: string | null, today: string): string | null {
  if (!start || !end) return null;
  if (today < start) return `여행까지 D-${daysBetween(today, start).length - 1}`;
  if (today > end) return "여행이 끝났어요";
  return `여행 중 ${daysBetween(start, today).length}일차`;
}

type Tile = {
  href: string;
  icon: LucideIcon;
  label: string;
  /** 크게 보여줄 숫자·금액 */
  big: string;
  /** 숫자 아래 한 줄 설명 */
  sub: string;
  /** 0~1. 얼마나 끝났나 (막대). 셀 게 없으면 null */
  progress: number | null;
  alert?: string | null;
};

/**
 * 여행 첫 화면 위쪽의 "한눈에 보기" (기획서: 총무를 위한 대시보드, 남은 일이 한눈에).
 * - 맨 위 연한 남색 띠: D-day와 "지금 할 일" 한 줄 (가장 급한 것 하나만)
 * - 아래 2×2 타일: 후보·일정·예약·정산을 큰 숫자와 진행 막대로
 * 각 탭이 이미 불러오는 목록을 그대로 쓰므로, 탭을 옮겨도 다시 불러오지 않고 실시간으로 같이 바뀐다.
 */
export function TripDashboard() {
  const trip = useCurrentTrip();
  const { data: places } = usePlaces(trip.id);
  const { data: items } = useItinerary(trip.id);
  const { data: bookings } = useBookings(trip.id);
  const { data: settlement } = useSettlement(trip.id);
  const { data: me } = useMe();
  const today = todayIso();

  const loading = !places || !items || !bookings || !settlement;
  if (loading) return <Skeleton className="mt-6 h-72 w-full rounded-lg" aria-label="한눈에 보기 불러오는 중" />;

  const candidates = places.filter((p) => p.status === "candidate");
  const notVoted = candidates.filter((p) => !p.votedByMe).length;
  const confirmed = places.filter((p) => p.status === "confirmed");
  const scheduled = new Set(items.flatMap((i) => (i.place ? [i.place.id] : [])));
  const unscheduled = confirmed.filter((p) => !scheduled.has(p.id)).length;
  const todo = bookings.filter((b) => b.status === "todo");
  const overdue = todo.filter((b) => b.dueDate && b.dueDate < today).length;
  const mine = todo.filter((b) => b.assignedToMe).length;
  const myNet = me ? settlement.balances.find((b) => b.person.id === me.id)?.net : undefined;
  const ratio = (done: number, total: number) => (total === 0 ? null : done / total);
  const base = `/trips/${trip.id}`;

  const tiles: Tile[] = [
    {
      href: base,
      icon: HeartIcon,
      label: "후보·투표",
      big: places.length === 0 ? "0곳" : `${candidates.length}곳`,
      sub: places.length === 0 ? "후보를 올려 보세요" : `투표 중 · 확정 ${confirmed.length}곳`,
      progress: ratio(confirmed.length, confirmed.length + candidates.length),
    },
    {
      href: `${base}/itinerary`,
      icon: CalendarDaysIcon,
      label: "일정",
      big: `${items.length}개`,
      sub: unscheduled > 0 ? `확정 장소 ${unscheduled}곳이 아직 일정 밖` : items.length === 0 ? "날짜별로 정리해요" : "확정 장소 모두 배치",
      progress: ratio(confirmed.length - unscheduled, confirmed.length),
    },
    {
      href: `${base}/bookings`,
      icon: ClipboardCheckIcon,
      label: "예약·할 일",
      big: bookings.length === 0 ? "0개" : todo.length === 0 ? "완료" : `${todo.length}개`,
      sub: bookings.length === 0 ? "아직 없어요" : todo.length === 0 ? "모두 끝났어요" : mine > 0 ? `남음 · 내 담당 ${mine}` : "남음",
      progress: ratio(bookings.length - todo.length, bookings.length),
      alert: overdue > 0 ? `마감 지남 ${overdue}` : null,
    },
    {
      href: `${base}/settlement`,
      icon: WalletIcon,
      label: "정산",
      big:
        myNet === undefined || myNet === 0
          ? formatMoney(settlement.totalSpent, settlement.baseCurrency)
          : formatMoney(Math.abs(myNet), settlement.baseCurrency),
      sub:
        settlement.totalSpent === 0
          ? "아직 지출이 없어요"
          : myNet === undefined || myNet === 0
            ? "함께 쓴 돈"
            : myNet > 0
              ? "내가 받을 돈"
              : "내가 낼 돈",
      progress: null,
    },
  ];

  // 지금 가장 먼저 할 일 하나 (급한 순서)
  const next: { text: string; href: string } | null =
    overdue > 0
      ? { text: `마감 지난 예약 ${overdue}개를 확인해 주세요`, href: `${base}/bookings` }
      : mine > 0
        ? { text: `내가 맡은 예약 ${mine}개가 남았어요`, href: `${base}/bookings` }
        : notVoted > 0
          ? { text: `아직 투표 안 한 후보가 ${notVoted}곳 있어요`, href: `${base}#places` }
          : unscheduled > 0
            ? { text: `확정 장소 ${unscheduled}곳을 일정에 넣어 주세요`, href: `${base}/itinerary` }
            : null;
  const countdown = tripCountdown(trip.startDate, trip.endDate, today);

  return (
    <section className="mt-6" aria-labelledby="dashboard-title">
      {/* 로고 남색은 너무 무거워서, 같은 계열의 연한 바탕에 글자만 남색으로 */}
      <div className="overflow-hidden rounded-lg bg-primary-soft text-primary dark:text-text">
        <div className="flex items-center justify-between gap-3 px-4 pt-4">
          <h2 id="dashboard-title" className="text-sm font-semibold opacity-70">
            한눈에 보기
          </h2>
          {countdown ? (
            <span className="rounded-full bg-point px-2.5 py-1 text-sm font-bold text-on-point">{countdown}</span>
          ) : null}
        </div>
        {next ? (
          <Link
            href={next.href}
            onClick={(e) => {
              // 같은 화면 안(#places)으로 가는 링크는 주소가 이미 #places면 다시 눌러도 움직이지 않는다 → 직접 스크롤
              const hash = next.href.split("#")[1];
              const target = hash ? document.getElementById(hash) : null;
              if (!target) return;
              e.preventDefault();
              target.scrollIntoView({ block: "start" });
              history.replaceState(null, "", `#${hash}`);
            }}
            className="mt-2 flex items-center gap-2 px-4 pb-4 text-base font-semibold break-keep hover:underline"
          >
            <BellRingIcon className="size-4 shrink-0 text-point-strong dark:text-point" />
            <span className="min-w-0 flex-1">{next.text}</span>
            <ChevronRightIcon className="size-4 shrink-0 opacity-70" />
          </Link>
        ) : (
          <p className="mt-2 px-4 pb-4 text-base font-semibold">지금 급한 일은 없어요</p>
        )}
      </div>

      <ul className="mt-2 grid grid-cols-2 gap-2">
        {tiles.map(({ href, icon: Icon, label, big, sub, progress, alert }) => (
          <li key={label}>
            <Link
              href={href}
              className="flex h-full flex-col rounded-lg border border-border bg-card p-3.5 transition-colors hover:border-primary/40"
            >
              <span className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                <Icon className="size-3.5" />
                {label}
                {alert ? <span className="ml-auto rounded-full bg-danger px-1.5 py-0.5 text-[10px] text-white">{alert}</span> : null}
              </span>
              <span className="mt-2 truncate text-2xl font-bold tracking-tight tabular-nums">{big}</span>
              <span className="mt-0.5 line-clamp-2 text-xs break-keep text-muted-foreground">{sub}</span>
              {progress !== null ? (
                <span className="mt-auto pt-3" aria-hidden>
                  <span className="block h-1.5 overflow-hidden rounded-full bg-muted">
                    <span className="block h-full rounded-full bg-point" style={{ width: `${Math.round(progress * 100)}%` }} />
                  </span>
                </span>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
