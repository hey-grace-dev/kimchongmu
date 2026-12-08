"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertDialog } from "@base-ui/react/alert-dialog";
import { ChevronRightIcon, ImagesIcon, LogOutIcon, Trash2Icon, UserPlusIcon } from "lucide-react";
import { toast } from "sonner";
import { ApiError, deleteTrip, fetchMyTrips, leaveTrip, type TripSummary } from "@/lib/api";
import { useMe } from "@/lib/expenseQueries";
import { dDayLabel, todayIso, tripSubtitle, tripTiming, type TripTiming } from "@/lib/format";
import { shareInvite } from "@/lib/invite";
import { forgetTripOffline } from "@/lib/offline";
import { tripKey } from "@/lib/tripQueries";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { SwipeAction, SwipeRow } from "@/components/SwipeRow";
import { Character } from "@/components/brand/Brand";
import { CoverBackdrop } from "@/components/CoverBackdrop";
import { cn } from "@/lib/utils";

/**
 * 로그인한 사람의 여행 목록. 로그인 안 했으면 아무것도 그리지 않고, 여행이 없으면 시작 안내를 보여준다.
 * - 맨 위: 가장 빠른 여행까지 D-n (여행 중이면 n일차)
 * - 다가오는 여행: 빠른 순, 줄마다 D-day. 표지 사진이 있으면 배경으로 깔린다
 * - 끝난 여행은 "지난 여행" 화면(/past)으로 모은다
 * 로그인을 먼저 확인하고 그때만 목록을 부른다 (로그인 안 한 방문자에게 401 오류가 쌓이지 않게).
 *
 * 카톡 채팅 목록처럼 줄을 왼쪽으로 밀면 오른쪽에 동그란 버튼이 나온다.
 * - 친구 초대하기 (초대 링크 공유)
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

  // 서버가 시작일 빠른 순(날짜 없는 여행은 맨 아래)으로 준다. 끝난 여행은 "지난 여행"으로 뺀다
  const today = todayIso();
  const all = trips.map((t) => ({ trip: t, timing: tripTiming(t, today) }));
  const current = all.filter((x) => x.timing.kind !== "past");
  const pastCount = all.length - current.length;
  const first = current[0];

  return (
    <>
      {first && (first.timing.kind === "upcoming" || first.timing.kind === "ongoing") ? (
        <NextTripBanner trip={first.trip} timing={first.timing} />
      ) : null}

      <section className="mt-7">
        <h2 className="text-sm font-semibold text-text-muted">다가오는 여행 {current.length}</h2>
        {current.length === 0 ? (
          <p className="mt-3 rounded-2xl border border-dashed border-border px-4 py-6 text-center text-sm text-text-muted">
            다가오는 여행이 없어요. 새 여행을 만들어 볼까요?
          </p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {current.map(({ trip: t, timing }) => {
              const organizer = t.myRole === "organizer";
              return (
                <li key={t.id}>
                  <SwipeRow
                    open={openId === t.id}
                    onOpenChange={(open) => setOpenId(open ? t.id : null)}
                    count={2}
                    actions={
                      <>
                        <SwipeAction
                          tone="primary"
                          onClick={() => void shareInvite(t.inviteCode, t.title)}
                          onFocus={() => setOpenId(t.id)}
                          aria-label={`${t.title} 친구 초대하기`}
                        >
                          <UserPlusIcon />
                        </SwipeAction>
                        <SwipeAction
                          onClick={() => setConfirming(t)}
                          onFocus={() => setOpenId(t.id)}
                          aria-label={`${t.title} ${organizer ? "삭제" : "나가기"}`}
                        >
                          {organizer ? <Trash2Icon /> : <LogOutIcon />}
                        </SwipeAction>
                      </>
                    }
                  >
                    <TripRow trip={t} timing={timing} />
                  </SwipeRow>
                </li>
              );
            })}
          </ul>
        )}
        {current.length > 0 ? <p className="mt-2 text-center text-xs text-text-subtle">왼쪽으로 밀면 초대·삭제할 수 있어요</p> : null}
      </section>

      <Link
        href="/past"
        className="mt-5 flex items-center gap-3 rounded-2xl bg-primary-soft px-4 py-3.5 transition-opacity hover:opacity-90"
      >
        <ImagesIcon className="size-5 shrink-0 text-primary" />
        <span className="min-w-0 flex-1">
          <span className="block font-bold text-primary">지난 여행 {pastCount > 0 ? pastCount : ""}</span>
          <span className="block text-xs text-text-muted">함께 다녀온 여행을 다시 꺼내 봐요</span>
        </span>
        <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
      </Link>

      <RemoveTripDialog
        trip={confirming}
        onClose={() => setConfirming(null)}
        onDone={() => {
          setConfirming(null);
          setOpenId(null);
        }}
      />
    </>
  );
}

/** 맨 위: 가장 빠른 여행까지 D-n (여행 중이면 n일차). 표지 사진이 있으면 배경으로 */
function NextTripBanner({ trip, timing }: { trip: TripSummary; timing: Extract<TripTiming, { kind: "upcoming" | "ongoing" }> }) {
  return (
    <Link
      href={`/trips/${trip.id}`}
      aria-label={`${timing.kind === "ongoing" ? "지금 여행 중" : "가장 빠른 여행까지"} ${dDayLabel(timing)}, ${trip.title}`}
      className={cn(
        "relative mt-6 block overflow-hidden rounded-3xl px-5 pt-5 pb-5 text-on-hero shadow-lg",
        // 사진이 있으면 남색 대신 검정 바탕 (사진이 푸르게 보이지 않게)
        trip.coverUrl ? "bg-black shadow-black/20" : "bg-hero shadow-primary/20",
      )}
    >
      <CoverBackdrop url={trip.coverUrl} />
      <Character onDark className="pointer-events-none absolute top-4 right-4 w-[52px] -rotate-3" />
      <p className="relative text-sm text-on-hero/80">{timing.kind === "ongoing" ? "지금 여행 중" : "가장 빠른 여행까지"}</p>
      <p className="relative mt-0.5 text-[40px] leading-none font-black tracking-tight tabular-nums">{dDayLabel(timing)}</p>
      <p className="relative mt-4 truncate pr-16 text-lg font-extrabold">{trip.title}</p>
      <p className="relative truncate text-sm text-on-hero/75">{tripSubtitle(trip)}</p>
    </Link>
  );
}

/** 여행 한 줄. 표지 사진이 있으면 사진 위에 흰 글씨, 없으면 흰 카드. 오른쪽에 D-day */
function TripRow({ trip: t, timing }: { trip: TripSummary; timing: TripTiming }) {
  const organizer = t.myRole === "organizer";
  const photo = !!t.coverUrl;
  return (
    <Link
      href={`/trips/${t.id}`}
      draggable={false}
      className={cn(
        "relative flex items-center gap-3 overflow-hidden rounded-2xl px-4",
        photo ? "bg-black py-5 text-white" : "border border-border bg-surface py-3.5 hover:bg-bg-subtle",
      )}
    >
      <CoverBackdrop url={t.coverUrl} />
      <div className="relative min-w-0 flex-1">
        <p className="flex items-center gap-1.5">
          <span className="truncate font-bold">{t.title}</span>
          {organizer ? (
            <span
              className={cn(
                "shrink-0 rounded-full px-1.5 py-px text-[10px] font-bold",
                photo ? "bg-white/20 text-on-hero" : "bg-primary-soft text-primary",
              )}
            >
              총무
            </span>
          ) : null}
        </p>
        <p className={cn("truncate text-sm", photo ? "text-on-hero/80" : "text-text-muted")}>
          {[tripSubtitle(t), `${t.memberCount}명`].filter(Boolean).join(" · ")}
        </p>
      </div>
      <span
        className={cn(
          "relative shrink-0 rounded-full px-2.5 py-1 text-xs font-extrabold tabular-nums",
          timing.kind === "ongoing"
            ? "bg-point text-white"
            : timing.kind === "upcoming"
              ? photo
                ? "bg-white text-primary"
                : "bg-primary text-primary-foreground"
              : photo
                ? "bg-white/20 text-on-hero"
                : "bg-muted text-muted-foreground",
        )}
      >
        {timing.kind === "ongoing" ? `여행 중 · ${dDayLabel(timing)}` : dDayLabel(timing)}
      </span>
    </Link>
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
