"use client";

import { useState, type FormEvent } from "react";
import { Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { ApiError, type Booking, type BookingType, type Member } from "@/lib/api";
import { useBookings, useCreateBooking, useDeleteBooking, useUpdateBooking } from "@/lib/bookingQueries";
import { bookingTypes } from "@/lib/bookings";
import { cn } from "@/lib/utils";
import { useDatePicker } from "@/components/DatePicker";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { Vouchers } from "./Vouchers";

/** 서랍을 여는 이유: 새로 만들기 또는 기존 것 고치기 */
export type DrawerTarget = { mode: "create" } | { mode: "edit"; booking: Booking };

type Props = {
  tripId: number;
  members: Member[];
  isOrganizer: boolean;
  target: DrawerTarget | null;
  onClose: () => void;
};

/** 예약·할 일 만들기/고치기 서랍. 아래에서 올라와 휴대폰 엄지로 쓰기 좋다 */
export function BookingDrawer({ target, onClose, ...rest }: Props) {
  return (
    <Drawer open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DrawerContent>
        {/* 다른 항목을 열면 폼을 새로 만든다(key) */}
        {target ? (
          <BookingForm
            key={target.mode === "edit" ? target.booking.id : "new"}
            booking={target.mode === "edit" ? target.booking : null}
            onClose={onClose}
            {...rest}
          />
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}

function BookingForm({
  tripId,
  members,
  isOrganizer,
  booking,
  onClose,
}: Omit<Props, "target"> & { booking: Booking | null }) {
  const create = useCreateBooking(tripId);
  const update = useUpdateBooking(tripId);
  const remove = useDeleteBooking(tripId);
  // 바우처 목록은 서랍을 연 뒤에도 바뀐다(내가 올리거나, 친구가 올려 실시간으로 반영). 그래서 캐시의 최신 값을 쓴다
  const { data: list } = useBookings(tripId);
  const live = booking ? (list?.find((b) => b.id === booking.id) ?? booking) : null;
  const [type, setType] = useState<BookingType>(booking?.type ?? "stay");
  const [dueDate, setDueDate] = useState<string | null>(booking?.dueDate ?? null);
  const duePicker = useDatePicker(dueDate, setDueDate);
  const saving = create.isPending || update.isPending;
  const canDelete = booking !== null && (booking.createdByMe || isOrganizer);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const assignee = form.get("assigneeId") as string;
    const input = {
      title: ((form.get("title") as string) ?? "").trim(),
      type,
      assigneeId: assignee ? Number(assignee) : null,
      dueDate,
      memo: ((form.get("memo") as string) ?? "").trim() || null,
    };
    try {
      if (booking) {
        await update.mutateAsync({ id: booking.id, input });
        toast.success("저장했어요");
      } else {
        await create.mutateAsync(input);
        toast.success(`"${input.title}"을(를) 추가했어요`);
      }
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiError && err.status === 404 ? "이미 지워진 항목이에요" : "저장하지 못했어요");
    }
  }

  async function onDelete() {
    if (!booking) return;
    try {
      await remove.mutateAsync(booking);
      toast(`"${booking.title}"을(를) 지웠어요`);
      onClose();
    } catch {
      toast.error("지우지 못했어요");
    }
  }

  return (
    <form onSubmit={onSubmit} className="mx-auto flex w-full max-w-md min-w-0 flex-col overflow-x-hidden">
      <DrawerHeader className="px-5 pt-5 pb-6">
        <DrawerTitle>{booking ? "예약·할 일 고치기" : "예약·할 일 추가"}</DrawerTitle>
      </DrawerHeader>

      <div className="flex min-w-0 flex-col gap-5 px-5 pb-2">
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2.5 text-sm font-medium">분류</legend>
          <div className="flex flex-wrap gap-2">
            {bookingTypes.map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                aria-pressed={type === value}
                onClick={() => setType(value)}
                className={cn(
                  "inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors",
                  type === value
                    ? "border-primary bg-accent font-semibold text-primary"
                    : "border-border text-muted-foreground hover:bg-muted",
                )}
              >
                <Icon className="size-4" /> {label}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="flex flex-col gap-2">
          <Label htmlFor="booking-title">이름</Label>
          <Input
            id="booking-title"
            name="title"
            required
            maxLength={200}
            defaultValue={booking?.title}
            placeholder="예) 숙소 예약, 입장권 사기, 환전"
          />
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
          <div className="flex min-w-0 flex-col gap-2">
            <Label htmlFor="booking-assignee">담당</Label>
            <NativeSelect
              id="booking-assignee"
              name="assigneeId"
              defaultValue={booking?.assignee?.id ?? ""}
              className="w-full"
            >
              <NativeSelectOption value="">정하지 않음</NativeSelectOption>
              {members.map((m) => (
                <NativeSelectOption key={m.id} value={m.id}>
                  {m.nickname}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          <div className="flex min-w-0 flex-col gap-2">
            <Label htmlFor="booking-due">마감일</Label>
            {duePicker.trigger({ id: "booking-due", placeholder: "없음" })}
          </div>
        </div>
        {/* 달력은 2열 칸 밖, 전체 너비로 펼친다 (좁은 칸에서 잘리지 않게) */}
        {duePicker.panel}

        <div className="flex flex-col gap-2">
          <Label htmlFor="booking-memo">메모 (선택)</Label>
          <Input
            id="booking-memo"
            name="memo"
            maxLength={2000}
            defaultValue={booking?.memo ?? ""}
            placeholder="예약 번호, 링크, 주의할 점"
          />
        </div>

        {live ? (
          <Vouchers tripId={tripId} booking={live} isOrganizer={isOrganizer} />
        ) : (
          <p className="text-xs text-muted-foreground">추가한 뒤 다시 열면 바우처(예약 확인서·티켓 사진)를 올릴 수 있어요.</p>
        )}
      </div>

      <DrawerFooter className="px-5 pt-4">
        <Button type="submit" size="lg" className="w-full" disabled={saving}>
          {saving ? <Spinner /> : null}
          {saving ? "저장하는 중…" : booking ? "저장" : "추가"}
        </Button>
        {canDelete ? (
          <Button type="button" variant="ghost" className="w-full text-destructive" onClick={onDelete} disabled={remove.isPending}>
            <Trash2Icon /> 지우기
          </Button>
        ) : null}
      </DrawerFooter>
    </form>
  );
}
