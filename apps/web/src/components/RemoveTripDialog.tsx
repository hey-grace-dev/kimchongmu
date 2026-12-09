"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Dialog } from "@base-ui/react/dialog";
import { toast } from "sonner";
import { ApiError, deleteTrip, leaveTrip, type TripSummary } from "@/lib/api";
import { forgetTripOffline } from "@/lib/offline";
import { tripKey } from "@/lib/tripQueries";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

/** 삭제·나가기 전에 한 번 더 묻는 창 */
export function RemoveTripDialog({ trip, onClose, onDone }: { trip: TripSummary | null; onClose: () => void; onDone: () => void }) {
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
    <Dialog.Root open={trip !== null} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/40 transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup role="alertdialog" className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2.5rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-lg bg-surface p-5 shadow-xl transition-[opacity,scale] duration-200 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
          <Dialog.Title className="text-lg font-bold break-keep">
            {organizer ? `'${trip?.title}' 여행을 삭제할까요?` : `'${trip?.title}'에서 나갈까요?`}
          </Dialog.Title>
          <Dialog.Description className="mt-2 text-sm text-text-muted">
            {organizer
              ? "후보·일정·예약·정산 기록이 모든 멤버에게서 사라지고, 되돌릴 수 없어요."
              : "내 여행 목록에서 사라져요. 초대 링크로 다시 들어올 수 있어요."}
          </Dialog.Description>
          <div className="mt-6 grid grid-cols-2 gap-2">
            <Dialog.Close render={<Button variant="outline" />}>취소</Dialog.Close>
            <Button className="bg-danger text-white hover:bg-danger/90" disabled={remove.isPending} onClick={() => trip && remove.mutate(trip)}>
              {remove.isPending ? <Spinner /> : null}
              {organizer ? "삭제" : "나가기"}
            </Button>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
