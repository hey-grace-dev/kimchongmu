"use client";

import { useState } from "react";
import { CheckIcon, ExternalLinkIcon, PlusIcon } from "lucide-react";
import { toast } from "sonner";
import type { Booking } from "@/lib/api";
import { useBookings, useSetBookingStatus } from "@/lib/bookingQueries";
import { AFFILIATE_NOTICE, AFFILIATE_REL, bookingLink, type TripInfo } from "@/lib/affiliate";
import { bookingTypeOf, dueLabel } from "@/lib/bookings";
import { useChecklist } from "@/lib/checklistQueries";
import { daysUntil, tripTiming, todayIso } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTabSwipe } from "@/components/useTabSwipe";
import { useCurrentTrip } from "../TripContext";
import { BookingDrawer, type DrawerTarget } from "./BookingDrawer";
import { ChecklistView } from "./ChecklistView";

/**
 * 예약·할 일 탭. 남색 머리에서 "예약·할 일 / 준비물"을 고르고, 아래 흰 시트에 목록을 둔다.
 * 둘 다 "출발 전에 챙길 것"이라 탭을 하나 더 늘리지 않고 이 안에 함께 둔다(아래 탭이 5개로 이미 꽉 찼다).
 */
const VIEWS = ["bookings", "packing"] as const;
type View = (typeof VIEWS)[number];

export function BookingsView() {
  const trip = useCurrentTrip();
  const [view, setView] = useState<View>("bookings");
  const [target, setTarget] = useState<DrawerTarget | null>(null);
  const swipe = useTabSwipe(VIEWS, view, setView);
  const today = todayIso();
  const timing = tripTiming(trip, today);

  return (
    // 휴대폰에서는 머리·내용 어디를 좌우로 밀어도 탭이 넘어간다
    <div {...swipe} className="flex flex-1 flex-col">
      <section className="relative -mx-5 -mt-6 bg-hero px-5 pt-7 pb-14 text-on-hero">
        <p className="truncate text-sm text-on-hero/75">
          {trip.title}
          {timing.kind === "upcoming" ? ` · 출발까지 ${timing.days}일` : ""}
        </p>
        <div className="mt-1 flex items-center justify-between gap-3">
          <h1 className="text-[26px] font-extrabold">{view === "bookings" ? "예약·할 일" : "준비물"}</h1>
          {view === "bookings" ? (
            <Button size="sm" variant="secondary" className="rounded-full" onClick={() => setTarget({ mode: "create" })}>
              <PlusIcon /> 추가
            </Button>
          ) : null}
        </div>
        <Tabs value={view} onValueChange={(v) => setView(v as View)} className="mt-5">
          <TabsList aria-label="보기" className="w-full rounded-xl bg-on-hero/12 p-1 group-data-horizontal/tabs:h-12">
            {(["bookings", "packing"] as const).map((v) => (
              <TabsTrigger
                key={v}
                value={v}
                className="rounded-lg font-bold text-on-hero/80 hover:text-on-hero data-active:bg-background data-active:text-primary"
              >
                {v === "bookings" ? "예약·할 일" : "준비물"}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        {view === "bookings" ? <BookingsSummary today={today} /> : <PackingSummary />}
      </section>

      <div key={view} className="relative z-10 -mx-5 -mt-8 flex flex-1 animate-in flex-col rounded-t-3xl bg-background px-5 pt-6 duration-200 fade-in">
        {view === "bookings" ? <BookingsTimeline today={today} onOpen={setTarget} /> : <ChecklistView tripId={trip.id} />}
      </div>

      <BookingDrawer
        tripId={trip.id}
        members={trip.members}
        isOrganizer={trip.myRole === "organizer"}
        target={target}
        onClose={() => setTarget(null)}
      />
    </div>
  );
}

/** 머리의 진행 막대: 일 하나가 한 칸. 끝난 것은 흰색, 마감 지난 것은 코랄 */
function BookingsSummary({ today }: { today: string }) {
  const trip = useCurrentTrip();
  const { data: bookings } = useBookings(trip.id);
  if (!bookings || bookings.length === 0) return null;
  const done = bookings.filter((b) => b.status === "booked").length;
  const overdue = bookings.filter((b) => b.status === "todo" && b.dueDate && b.dueDate < today).length;
  // 칸이 너무 많으면 가늘어지니 20개를 넘으면 막대 하나로
  const ordered = [...bookings].sort((a, b) => rank(a, today) - rank(b, today));
  const percent = Math.round((done / bookings.length) * 100);
  return (
    <div className="mt-4" aria-label="진행 상황">
      <div className="flex justify-between text-xs text-on-hero/85">
        <span>{done === bookings.length ? "모두 끝났어요 🎉" : `${bookings.length - done}개 남았어요`}</span>
        <span>
          {done}/{bookings.length} 완료
        </span>
      </div>
      <div className="mt-2 flex gap-1" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
        {bookings.length <= 20 ? (
          ordered.map((b) => (
            <span
              key={b.id}
              className={cn(
                "h-1.5 flex-1 rounded-full",
                b.status === "booked" ? "bg-on-hero" : b.dueDate && b.dueDate < today ? "bg-point" : "bg-on-hero/20",
              )}
            />
          ))
        ) : (
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-on-hero/20">
            <span className="block h-full rounded-full bg-on-hero" style={{ width: `${percent}%` }} />
          </span>
        )}
      </div>
      {overdue > 0 ? <p className="mt-2 text-xs font-semibold text-point">마감일이 지난 일이 {overdue}개 있어요</p> : null}
    </div>
  );
}

/** 끝난 것 → 마감 지난 것 → 나머지 (진행 막대가 왼쪽부터 차오르게) */
function rank(b: Booking, today: string) {
  if (b.status === "booked") return 0;
  if (b.dueDate && b.dueDate < today) return 1;
  return 2;
}

function PackingSummary() {
  const trip = useCurrentTrip();
  const { data: items } = useChecklist(trip.id);
  if (!items) return null;
  const shared = items.filter((i) => !i.personal);
  const mine = items.filter((i) => i.personal);
  return (
    <div className="mt-4 grid grid-cols-2 gap-2.5">
      <PackStat label="공용" done={shared.filter((i) => i.done).length} total={shared.length} />
      <PackStat label="내 것" done={mine.filter((i) => i.done).length} total={mine.length} />
    </div>
  );
}

function PackStat({ label, done, total }: { label: string; done: number; total: number }) {
  const percent = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="rounded-2xl bg-on-hero/10 px-3.5 py-3">
      <p className="text-xs text-on-hero/75">{label}</p>
      <p className="mt-0.5 text-lg font-extrabold">{total ? `${done}/${total} 챙김` : "아직 없어요"}</p>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-on-hero/15">
        <div className="h-full rounded-full bg-point transition-[width]" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

type Bucket = { key: string; title: string; tone: "point" | "primary" | "muted"; items: Booking[] };

/** 마감일 순서로 묶기: 이미 지남 → 이번 주(7일 안) → 다음 주 → 나중에 → 마감일 없음 → 끝 */
function buckets(bookings: Booking[], today: string): Bucket[] {
  const todo = bookings.filter((b) => b.status === "todo").sort((a, b) => (a.dueDate ?? "9").localeCompare(b.dueDate ?? "9"));
  const left = (b: Booking) => (b.dueDate ? daysUntil(today, b.dueDate) : null);
  const list: Bucket[] = [
    { key: "late", title: "이미 지남", tone: "point", items: todo.filter((b) => (left(b) ?? 0) < 0) },
    { key: "week", title: "이번 주", tone: "primary", items: todo.filter((b) => { const d = left(b); return d !== null && d >= 0 && d < 7; }) },
    { key: "next", title: "다음 주", tone: "primary", items: todo.filter((b) => { const d = left(b); return d !== null && d >= 7 && d < 14; }) },
    { key: "later", title: "나중에", tone: "primary", items: todo.filter((b) => (left(b) ?? -1) >= 14) },
    { key: "none", title: "마감일 없음", tone: "primary", items: todo.filter((b) => !b.dueDate) },
    { key: "done", title: "끝", tone: "muted", items: bookings.filter((b) => b.status === "booked") },
  ];
  return list.filter((b) => b.items.length > 0);
}

/**
 * 예약·할 일 목록: 마감일 타임라인
 * - 왼쪽 세로선에 "이미 지남 / 이번 주 / 다음 주 …" 점을 찍고 그 아래에 카드
 * - 오른쪽 체크를 누르면 바로 완료, 카드를 누르면 고치기
 */
function BookingsTimeline({ today, onOpen }: { today: string; onOpen: (t: DrawerTarget) => void }) {
  const trip = useCurrentTrip();
  const { data: bookings } = useBookings(trip.id);
  const setStatus = useSetBookingStatus(trip.id);

  function toggle(booking: Booking) {
    const status = booking.status === "todo" ? "booked" : "todo";
    setStatus.mutate(
      { booking, status },
      {
        onSuccess: () => {
          if (status === "booked") toast.success(`${booking.title} · 완료!`);
        },
        onError: () => toast.error("바꾸지 못했어요"),
      },
    );
  }

  if (bookings === undefined) {
    return (
      <div className="flex flex-col gap-2" aria-busy="true" aria-label="예약·할 일 불러오는 중">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-16 w-full rounded-2xl" />
        ))}
      </div>
    );
  }

  if (bookings.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
        아직 예약·할 일이 없어요.
        <br />
        항공권, 숙소, 입장권처럼 누군가 해야 할 일을 올려 보세요.
        <div className="mt-4">
          <Button size="sm" onClick={() => onOpen({ mode: "create" })}>
            <PlusIcon /> 첫 할 일 추가
          </Button>
        </div>
      </div>
    );
  }

  const groups = buckets(bookings, today);
  // 제휴 링크(숙소·입장권)에 채울 여행 정보
  const info: TripInfo = { city: trip.city, startDate: trip.startDate, endDate: trip.endDate, people: trip.members.length };
  const hasLink = bookings.some((b) => b.status !== "booked" && bookingLink(b.type, b.title, info));
  return (
    <>
    <ol className="pb-4">
      {groups.map((g, gi) => (
        <li key={g.key} className="flex gap-3">
          <div className="flex w-3.5 shrink-0 flex-col items-center" aria-hidden>
            <span
              className={cn(
                "mt-1 size-3 rounded-full",
                g.tone === "point" ? "bg-point" : g.tone === "primary" ? "bg-primary" : "bg-muted-foreground/40",
              )}
            />
            {gi < groups.length - 1 ? <span className="mt-1 w-0.5 flex-1 bg-border" /> : null}
          </div>
          <section className="min-w-0 flex-1 pb-5" aria-label={g.title}>
            <h2
              className={cn(
                "text-[13px] font-extrabold",
                g.tone === "point" ? "text-point" : g.tone === "primary" ? "text-primary" : "text-muted-foreground",
              )}
            >
              {g.title} <span className="font-semibold opacity-70">{g.items.length}</span>
            </h2>
            <div className="mt-2 flex flex-col gap-2">
              {g.items.map((b) => (
                <BookingCard
                  key={b.id}
                  booking={b}
                  today={today}
                  link={b.status === "booked" ? null : bookingLink(b.type, b.title, info)}
                  onToggle={() => toggle(b)}
                  onOpen={() => onOpen({ mode: "edit", booking: b })}
                />
              ))}
            </div>
          </section>
        </li>
      ))}
    </ol>
    {hasLink ? <p className="pb-4 text-center text-[11px] text-muted-foreground">{AFFILIATE_NOTICE}</p> : null}
    </>
  );
}

/** "2026-12-10" → "12.10" */
function shortDate(iso: string) {
  const [, m, d] = iso.split("-");
  return `${Number(m)}.${Number(d)}`;
}

function BookingCard({
  booking,
  today,
  link,
  onToggle,
  onOpen,
}: {
  booking: Booking;
  today: string;
  /** 아직 안 한 숙소·티켓: 여행 정보를 채운 제휴 검색 링크 */
  link?: { href: string; label: string } | null;
  onToggle: () => void;
  onOpen: () => void;
}) {
  const { icon: TypeIcon, label } = bookingTypeOf(booking.type);
  const isDone = booking.status === "booked";
  const due = booking.dueDate && !isDone ? dueLabel(booking.dueDate, today) : null;
  const late = due?.tone === "danger";
  const meta = [
    booking.dueDate ? shortDate(booking.dueDate) : null,
    booking.assignedToMe ? "내가 담당" : booking.assignee ? `${booking.assignee.nickname} 담당` : "담당 없음",
    booking.attachments.length > 0 ? `바우처 ${booking.attachments.length}` : null,
  ].filter(Boolean);

  return (
    <article
      className={cn(
        "rounded-2xl p-3",
        isDone ? "bg-muted opacity-60" : late ? "border border-point/50 bg-point-soft/40" : "border border-border bg-card",
      )}
    >
      <div className="flex items-center gap-3">
      {/* 카드를 누르면 고치기 서랍, 오른쪽 체크를 누르면 완료·되돌리기 */}
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary" aria-label={label}>
          <TypeIcon className="size-[18px]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn("block truncate font-bold", isDone && "line-through")}>{booking.title}</span>
          <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
            {due ? (
              <span
                className={cn(
                  "shrink-0 font-semibold",
                  due.tone === "danger" && "text-danger",
                  due.tone === "warning" && "text-warning",
                )}
              >
                {due.text}
              </span>
            ) : null}
            <span className="truncate">{meta.join(" · ")}</span>
          </span>
        </span>
      </button>
      <button
        type="button"
        role="checkbox"
        aria-checked={isDone}
        aria-label={isDone ? `${booking.title} 완료 취소` : `${booking.title} 완료`}
        onClick={onToggle}
        className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-lg border-2 transition-colors",
          isDone ? "border-primary bg-primary text-primary-foreground" : late ? "border-point" : "border-border hover:border-primary",
        )}
      >
        {isDone ? <CheckIcon className="size-4" strokeWidth={3} /> : null}
      </button>
      </div>
      {link ? (
        <a
          href={link.href}
          target="_blank"
          rel={AFFILIATE_REL}
          className="mt-2.5 ml-12 inline-flex items-center gap-1 rounded-full bg-primary-soft px-3 py-1.5 text-xs font-semibold text-primary"
        >
          {link.label} <ExternalLinkIcon className="size-3" />
        </a>
      ) : null}
    </article>
  );
}
