"use client";

import { useRef, useState, type PointerEvent, type ReactNode } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertDialog } from "@base-ui/react/alert-dialog";
import { LogOutIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { ApiError, deleteTrip, fetchMyTrips, leaveTrip, type TripSummary } from "@/lib/api";
import { useMe } from "@/lib/expenseQueries";
import { tripSubtitle } from "@/lib/format";
import { cn } from "@/lib/utils";
import { forgetTripOffline } from "@/lib/offline";
import { tripKey } from "@/lib/tripQueries";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

/**
 * 로그인한 사람의 여행 목록. 로그인 안 했으면 아무것도 그리지 않고, 여행이 없으면 시작 안내를 보여준다.
 * 로그인을 먼저 확인하고 그때만 목록을 부른다 (로그인 안 한 방문자에게 401 오류가 쌓이지 않게).
 *
 * 카톡 채팅 목록처럼 줄을 왼쪽으로 밀면 오른쪽에 빨간 버튼이 나온다.
 * - 총무: 삭제 (모든 멤버에게서 사라진다)
 * - 멤버: 나가기 (내 목록에서만 사라진다. 초대 링크로 다시 들어올 수 있다)
 * 누르면 한 번 더 묻고 나서 실행한다.
 */
export function MyTrips() {
  const { data: me } = useMe();
  const { data: trips } = useQuery({ queryKey: ["my-trips"], queryFn: fetchMyTrips, enabled: !!me, retry: false });
  // 밀어서 버튼이 보이는 줄은 한 번에 하나만
  const [openId, setOpenId] = useState<number | null>(null);
  const [confirming, setConfirming] = useState<TripSummary | null>(null);

  if (!trips) return null;
  if (trips.length === 0) {
    return (
      <p className="mt-8 rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-text-muted">
        아직 여행이 없어요.
        <br />
        새 여행을 만들거나, 받은 초대 링크로 들어와 주세요.
      </p>
    );
  }

  return (
    <section className="mt-8">
      <h2 className="text-sm font-semibold text-text-muted">내 여행</h2>
      <ul className="mt-3 flex flex-col gap-2">
        {trips.map((t) => {
          const organizer = t.myRole === "organizer";
          return (
            <li key={t.id}>
              <SwipeRow
                open={openId === t.id}
                onOpenChange={(open) => setOpenId(open ? t.id : null)}
                action={
                  <button
                    type="button"
                    onClick={() => setConfirming(t)}
                    onFocus={() => setOpenId(t.id)}
                    aria-label={`${t.title} ${organizer ? "삭제" : "나가기"}`}
                    className="flex size-12 items-center justify-center rounded-full bg-danger text-white shadow-md active:scale-95"
                  >
                    {organizer ? <Trash2Icon className="size-5" /> : <LogOutIcon className="size-5" />}
                  </button>
                }
              >
                <Link
                  href={`/trips/${t.id}`}
                  draggable={false}
                  className="flex items-center gap-3 rounded-lg border border-border bg-surface px-4 py-3 hover:bg-bg-subtle"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{t.title}</p>
                    <p className="truncate text-sm text-text-muted">
                      {[tripSubtitle(t), `${t.memberCount}명`].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  {organizer ? (
                    <span className="rounded-full bg-primary-soft px-2 py-0.5 text-xs font-semibold text-primary">총무</span>
                  ) : null}
                </Link>
              </SwipeRow>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-center text-xs text-text-subtle">왼쪽으로 밀면 삭제할 수 있어요</p>

      <RemoveTripDialog
        trip={confirming}
        onClose={() => setConfirming(null)}
        onDone={() => {
          setConfirming(null);
          setOpenId(null);
        }}
      />
    </section>
  );
}

/** 카드가 왼쪽으로 밀리는 거리. 비는 자리 가운데에 동그란 버튼(48px)이 뜬다 */
const ACTION_WIDTH = 72;

/**
 * 왼쪽으로 밀면 카드가 통째로 밀리고, 오른쪽 빈자리에 동그란 버튼(action)이 떠오르는 줄.
 * 버튼은 민 만큼 점점 커지고 진해진다.
 * - 가로로 민 것만 처리하고, 세로로 움직이면 그냥 화면이 스크롤되게 둔다(touch-action: pan-y).
 * - 절반 넘게 밀고 놓으면 열리고, 덜 밀면 제자리로.
 * - 밀다가 놓았을 때나, 열린 상태에서 누르면 링크로 넘어가지 않고 닫기만 한다.
 */
function SwipeRow({
  open,
  onOpenChange,
  action,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  action: ReactNode;
  children: ReactNode;
}) {
  const [dragX, setDragX] = useState<number | null>(null);
  const gesture = useRef<{ x: number; y: number; from: number; horizontal: boolean | null; moved: boolean } | null>(null);
  const swallowClick = useRef(false);

  const offset = dragX ?? (open ? -ACTION_WIDTH : 0);
  // 0(안 밀림) ~ 1(다 밀림). 동그란 버튼의 크기·진하기에 쓴다
  const progress = Math.min(1, -offset / ACTION_WIDTH);

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    gesture.current = { x: e.clientX, y: e.clientY, from: open ? -ACTION_WIDTH : 0, horizontal: null, moved: false };
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (g.horizontal === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      g.horizontal = Math.abs(dx) > Math.abs(dy);
      if (!g.horizontal) return;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    if (!g.horizontal) return;
    g.moved = true;
    // 오른쪽으로는 안 밀리고, 왼쪽으로는 버튼 너비보다 조금 더(고무줄처럼)까지만
    setDragX(Math.max(-ACTION_WIDTH * 1.25, Math.min(0, g.from + dx)));
  }

  function onPointerEnd() {
    const g = gesture.current;
    gesture.current = null;
    if (!g?.moved || dragX === null) {
      setDragX(null);
      return;
    }
    swallowClick.current = true;
    onOpenChange(dragX < -ACTION_WIDTH / 2);
    setDragX(null);
  }

  return (
    <div className="relative overflow-hidden">
      {/* 카드 뒤 오른쪽 자리. 안 밀렸을 때는 투명·작게, 밀수록 커지며 나타난다 (키보드로 닿으면 줄이 열린다) */}
      <div
        className={cn(
          "absolute inset-y-0 right-0 flex items-center justify-center",
          dragX === null && "transition-[opacity,transform] duration-200",
        )}
        style={{ width: ACTION_WIDTH, opacity: progress, transform: `scale(${0.6 + 0.4 * progress})` }}
      >
        {action}
      </div>
      <div
        className="relative touch-pan-y"
        style={{
          transform: `translateX(${offset}px)`,
          transition: dragX === null ? "transform 200ms ease-out" : "none",
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClickCapture={(e) => {
          if (swallowClick.current || open) {
            e.preventDefault();
            e.stopPropagation();
            if (!swallowClick.current) onOpenChange(false);
          }
          swallowClick.current = false;
        }}
      >
        {children}
      </div>
    </div>
  );
}

/** 삭제·나가기 전에 한 번 더 묻는 창 */
function RemoveTripDialog({ trip, onClose, onDone }: { trip: TripSummary | null; onClose: () => void; onDone: () => void }) {
  const qc = useQueryClient();
  const organizer = trip?.myRole === "organizer";
  const remove = useMutation({
    mutationFn: (t: TripSummary) => (t.myRole === "organizer" ? deleteTrip(t.id) : leaveTrip(t.id)),
    onSuccess: (_, t) => {
      qc.setQueryData<TripSummary[]>(["my-trips"], (list) => list?.filter((x) => x.id !== t.id));
      qc.removeQueries({ queryKey: tripKey(t.id) });
      forgetTripOffline(t.id);
      toast.success(t.myRole === "organizer" ? "여행을 삭제했어요" : "여행에서 나왔어요");
      onDone();
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError && err.status === 409
          ? "정산에 들어간 지출이 있어서 나갈 수 없어요. 지출을 먼저 정리해 주세요"
          : "처리하지 못했어요. 잠시 후 다시 시도해 주세요",
      );
    },
  });

  return (
    <AlertDialog.Root open={trip !== null} onOpenChange={(open) => !open && onClose()}>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="fixed inset-0 z-50 bg-black/40 transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <AlertDialog.Popup className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2.5rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-lg bg-surface p-5 shadow-xl transition-[opacity,scale] duration-200 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
          <AlertDialog.Title className="text-lg font-bold break-keep">
            {organizer ? `'${trip?.title}' 여행을 삭제할까요?` : `'${trip?.title}'에서 나갈까요?`}
          </AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-sm text-text-muted">
            {organizer
              ? "후보·일정·예약·정산 기록이 모든 멤버에게서 사라지고, 되돌릴 수 없어요."
              : "내 여행 목록에서 사라져요. 초대 링크로 다시 들어올 수 있어요."}
          </AlertDialog.Description>
          <div className="mt-6 grid grid-cols-2 gap-2">
            <AlertDialog.Close render={<Button variant="outline" />}>취소</AlertDialog.Close>
            <Button className="bg-danger text-white hover:bg-danger/90" disabled={remove.isPending} onClick={() => trip && remove.mutate(trip)}>
              {remove.isPending ? <Spinner /> : null}
              {organizer ? "삭제" : "나가기"}
            </Button>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
