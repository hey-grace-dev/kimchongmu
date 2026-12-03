"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertDialog } from "@base-ui/react/alert-dialog";
import { LogOutIcon, Trash2Icon, UserPlusIcon } from "lucide-react";
import { toast } from "sonner";
import { ApiError, deleteTrip, fetchMyTrips, leaveTrip, type TripSummary } from "@/lib/api";
import { useMe } from "@/lib/expenseQueries";
import { tripSubtitle } from "@/lib/format";
import { shareInvite } from "@/lib/invite";
import { forgetTripOffline } from "@/lib/offline";
import { tripKey } from "@/lib/tripQueries";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { SwipeAction, SwipeRow } from "@/components/SwipeRow";

/**
 * 로그인한 사람의 여행 목록. 로그인 안 했으면 아무것도 그리지 않고, 여행이 없으면 시작 안내를 보여준다.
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
      <p className="mt-2 text-center text-xs text-text-subtle">왼쪽으로 밀면 초대·삭제할 수 있어요</p>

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
