"use client";

import { useState } from "react";
import { CheckIcon, PaperclipIcon, PlusIcon } from "lucide-react";
import { toast } from "sonner";
import type { Booking } from "@/lib/api";
import { useBookings, useSetBookingStatus } from "@/lib/bookingQueries";
import { bookingTypeOf, dueLabel } from "@/lib/bookings";
import { todayIso } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentTrip } from "../TripContext";
import { BookingDrawer, type DrawerTarget } from "./BookingDrawer";
import { ChecklistView } from "./ChecklistView";

/**
 * 예약·할 일 탭. 위쪽에서 "예약·할 일 / 준비물"을 고른다.
 * 둘 다 "출발 전에 챙길 것"이라 탭을 하나 더 늘리지 않고 이 안에 함께 둔다(아래 탭이 5개로 이미 꽉 찼다).
 */
export function BookingsView() {
  const trip = useCurrentTrip();
  const [view, setView] = useState<"bookings" | "packing">("bookings");
  return (
    <>
      <div role="tablist" aria-label="보기" className="mb-5 grid grid-cols-2 rounded-lg bg-muted p-1 text-sm">
        {(
          [
            ["bookings", "예약·할 일"],
            ["packing", "준비물"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={view === key}
            onClick={() => setView(key)}
            className={cn(
              "rounded-md py-1.5 font-medium transition-colors",
              view === key ? "bg-background text-foreground shadow-sm" : "text-muted-foreground",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      {view === "bookings" ? (
        <BookingsList />
      ) : (
        <>
          <h1 className="text-2xl font-bold">준비물</h1>
          <p className="mt-1 text-sm text-muted-foreground">빠뜨리기 쉬운 것들을 같이 챙겨요</p>
          <ChecklistView tripId={trip.id} />
        </>
      )}
    </>
  );
}

/**
 * 예약·할 일 목록
 * - 위: 진행 막대(몇 개 남았는지, 마감 지난 것이 몇 개인지) → 총무가 한눈에 보는 곳
 * - 내가 맡은 일 / 남은 일 / 완료 순서. 체크를 누르면 바로 완료, 카드를 누르면 고치기
 */
function BookingsList() {
  const trip = useCurrentTrip();
  const { data: bookings } = useBookings(trip.id);
  const setStatus = useSetBookingStatus(trip.id);
  const [target, setTarget] = useState<DrawerTarget | null>(null);
  const today = todayIso();

  const todo = bookings?.filter((b) => b.status === "todo") ?? [];
  const mine = todo.filter((b) => b.assignedToMe);
  const others = todo.filter((b) => !b.assignedToMe);
  const done = bookings?.filter((b) => b.status === "booked") ?? [];
  const overdue = todo.filter((b) => b.dueDate && b.dueDate < today).length;
  const total = bookings?.length ?? 0;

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

  const card = (b: Booking) => (
    <BookingCard key={b.id} booking={b} today={today} onToggle={() => toggle(b)} onOpen={() => setTarget({ mode: "edit", booking: b })} />
  );

  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold">예약·할 일</h1>
          <p className="mt-1 truncate text-sm text-muted-foreground">누가 언제까지 할지 정해 두세요</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setTarget({ mode: "create" })}>
          <PlusIcon /> 추가
        </Button>
      </div>

      {bookings === undefined ? (
        <div className="mt-6 flex flex-col gap-2" aria-busy="true" aria-label="예약·할 일 불러오는 중">
          <Skeleton className="h-14 w-full rounded-lg" />
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-16 w-full rounded-lg" />
          ))}
        </div>
      ) : total === 0 ? (
        <div className="mt-6 rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          아직 예약·할 일이 없어요.
          <br />
          항공권, 숙소, 입장권처럼 누군가 해야 할 일을 올려 보세요.
          <div className="mt-4">
            <Button size="sm" onClick={() => setTarget({ mode: "create" })}>
              <PlusIcon /> 첫 할 일 추가
            </Button>
          </div>
        </div>
      ) : (
        <>
          <Progress done={done.length} total={total} overdue={overdue} />
          <div className="mt-6 flex flex-col gap-6">
            {mine.length > 0 ? <Group title={`내가 맡은 일 ${mine.length}`}>{mine.map(card)}</Group> : null}
            {others.length > 0 ? (
              <Group title={mine.length > 0 ? `다른 남은 일 ${others.length}` : `남은 일 ${others.length}`}>{others.map(card)}</Group>
            ) : null}
            {done.length > 0 ? <Group title={`완료 ${done.length}`}>{done.map(card)}</Group> : null}
          </div>
        </>
      )}

      <BookingDrawer
        tripId={trip.id}
        members={trip.members}
        isOrganizer={trip.myRole === "organizer"}
        target={target}
        onClose={() => setTarget(null)}
      />
    </>
  );
}

function Progress({ done, total, overdue }: { done: number; total: number; overdue: number }) {
  const percent = Math.round((done / total) * 100);
  return (
    <section className="mt-6 rounded-lg border border-border bg-card p-4" aria-label="진행 상황">
      <div className="flex items-baseline justify-between">
        <p className="font-semibold">
          {done === total ? "모두 끝났어요 🎉" : `${total - done}개 남았어요`}
        </p>
        <p className="text-sm text-muted-foreground">
          {done}/{total} 완료
        </p>
      </div>
      <div
        className="mt-3 h-2 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className="h-full rounded-full bg-point transition-[width]" style={{ width: `${percent}%` }} />
      </div>
      {overdue > 0 ? <p className="mt-2 text-sm font-medium text-danger">마감일이 지난 일이 {overdue}개 있어요</p> : null}
    </section>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-xs font-semibold text-muted-foreground">{title}</h2>
      {children}
    </section>
  );
}

function BookingCard({
  booking,
  today,
  onToggle,
  onOpen,
}: {
  booking: Booking;
  today: string;
  onToggle: () => void;
  onOpen: () => void;
}) {
  const { icon: TypeIcon, label } = bookingTypeOf(booking.type);
  const isDone = booking.status === "booked";
  const due = booking.dueDate && !isDone ? dueLabel(booking.dueDate, today) : null;

  return (
    <article className={cn("flex items-center gap-3 rounded-lg border border-border bg-card p-3", isDone && "opacity-60")}>
      {/* 체크 버튼: 누르면 완료·되돌리기. 카드의 나머지 부분을 누르면 고치기 서랍 */}
      <button
        type="button"
        role="checkbox"
        aria-checked={isDone}
        aria-label={isDone ? `${booking.title} 완료 취소` : `${booking.title} 완료`}
        onClick={onToggle}
        className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
          isDone ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary",
        )}
      >
        {isDone ? <CheckIcon className="size-4" strokeWidth={3} /> : null}
      </button>

      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <div className="min-w-0 flex-1">
          <p className={cn("flex items-center gap-1.5 font-semibold", isDone && "line-through")}>
            <TypeIcon className="size-4 shrink-0 text-muted-foreground" aria-label={label} />
            <span className="truncate">{booking.title}</span>
          </p>
          <p className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
            {due ? (
              <span
                className={cn(
                  "font-semibold",
                  due.tone === "danger" && "text-danger",
                  due.tone === "warning" && "text-warning",
                )}
              >
                {due.text}
              </span>
            ) : null}
            {booking.attachments.length > 0 ? (
              <span className="inline-flex shrink-0 items-center gap-0.5" aria-label={`바우처 ${booking.attachments.length}개`}>
                <PaperclipIcon className="size-3" />
                {booking.attachments.length}
              </span>
            ) : null}
            {booking.memo ? <span className="truncate">{booking.memo}</span> : null}
          </p>
        </div>
        {booking.assignee ? (
          <Avatar size="sm" className="size-7" aria-label={`담당: ${booking.assignee.nickname}`}>
            {booking.assignee.avatarUrl ? <AvatarImage src={booking.assignee.avatarUrl} alt="" /> : null}
            <AvatarFallback>{booking.assignee.nickname.slice(0, 1)}</AvatarFallback>
          </Avatar>
        ) : (
          <span className="text-xs text-muted-foreground">담당 없음</span>
        )}
      </button>
    </article>
  );
}
