"use client";

import Link from "next/link";
import { CalendarDaysIcon, ChevronRightIcon, ClipboardCheckIcon, HeartIcon, WalletIcon, type LucideIcon } from "lucide-react";
import { useBookings } from "@/lib/bookingQueries";
import { todayIso } from "@/lib/bookings";
import { useMe, useSettlement } from "@/lib/expenseQueries";
import { daysBetween } from "@/lib/format";
import { useItinerary } from "@/lib/itineraryQueries";
import { formatMoney } from "@/lib/money";
import { usePlaces } from "@/lib/placeQueries";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentTrip } from "./TripContext";

/** "여행까지 D-12" / "여행 중 2일차" / "여행이 끝났어요" */
function tripCountdown(start: string | null, end: string | null, today: string): string | null {
  if (!start || !end) return null;
  if (today < start) return `여행까지 D-${daysBetween(today, start).length - 1}`;
  if (today > end) return "여행이 끝났어요";
  return `여행 중 ${daysBetween(start, today).length}일차`;
}

type Row = { href: string; icon: LucideIcon; label: string; value: string | null; alert?: string | null };

/**
 * 여행 첫 화면 위쪽의 "한눈에 보기" (기획서: 총무를 위한 대시보드, 남은 일이 한눈에).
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
  if (loading) return <Skeleton className="mt-6 h-48 w-full rounded-lg" aria-label="한눈에 보기 불러오는 중" />;

  const voting = places.filter((p) => p.status === "candidate").length;
  const confirmed = places.filter((p) => p.status === "confirmed");
  const scheduled = new Set(items.flatMap((i) => (i.place ? [i.place.id] : [])));
  const unscheduled = confirmed.filter((p) => !scheduled.has(p.id)).length;
  const todo = bookings.filter((b) => b.status === "todo");
  const overdue = todo.filter((b) => b.dueDate && b.dueDate < today).length;
  const mine = todo.filter((b) => b.assignedToMe).length;
  const myNet = me ? settlement.balances.find((b) => b.person.id === me.id)?.net : undefined;

  const rows: Row[] = [
    {
      href: `/trips/${trip.id}`,
      icon: HeartIcon,
      label: "후보·투표",
      value: places.length === 0 ? "아직 후보가 없어요" : `투표 중 ${voting}곳 · 확정 ${confirmed.length}곳`,
    },
    {
      href: `/trips/${trip.id}/itinerary`,
      icon: CalendarDaysIcon,
      label: "일정",
      value: unscheduled > 0 ? `일정 밖 확정 장소 ${unscheduled}곳` : `${items.length}개 일정`,
    },
    {
      href: `/trips/${trip.id}/bookings`,
      icon: ClipboardCheckIcon,
      label: "예약·할 일",
      value: bookings.length === 0 ? "아직 없어요" : todo.length === 0 ? "모두 끝났어요" : `${todo.length}개 남음${mine > 0 ? ` · 내 담당 ${mine}` : ""}`,
      alert: overdue > 0 ? `마감 지남 ${overdue}` : null,
    },
    {
      href: `/trips/${trip.id}/settlement`,
      icon: WalletIcon,
      label: "정산",
      value:
        settlement.totalSpent === 0
          ? "아직 기록한 지출이 없어요"
          : myNet === undefined || myNet === 0
            ? `총 ${formatMoney(settlement.totalSpent, settlement.baseCurrency)}`
            : myNet > 0
              ? `내가 받을 돈 ${formatMoney(myNet, settlement.baseCurrency)}`
              : `내가 낼 돈 ${formatMoney(-myNet, settlement.baseCurrency)}`,
    },
  ];
  const countdown = tripCountdown(trip.startDate, trip.endDate, today);

  return (
    <section className="mt-6 rounded-lg border border-border bg-card" aria-label="한눈에 보기">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <h2 className="text-sm font-semibold">한눈에 보기</h2>
        {countdown ? <span className="text-sm font-semibold text-primary">{countdown}</span> : null}
      </div>
      <ul>
        {rows.map(({ href, icon: Icon, label, value, alert }) => (
          <li key={label} className="border-b border-border last:border-b-0">
            <Link href={href} className="flex items-center gap-3 px-4 py-3 hover:bg-muted">
              <Icon className="size-4 shrink-0 text-muted-foreground" />
              <span className="w-20 shrink-0 text-sm text-muted-foreground">{label}</span>
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{value}</span>
              {alert ? <span className={cn("shrink-0 text-xs font-semibold text-danger")}>{alert}</span> : null}
              <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
