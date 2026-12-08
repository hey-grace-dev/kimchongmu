"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { MapPinIcon, MapPinOffIcon, MapPinnedIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError, fetchItinerary, itemName, type ItineraryItem } from "@/lib/api";
import { formatDay } from "@/lib/format";
import { itineraryKey, useDeleteItinerary, useLocateItinerary, useMoveItinerary, useUpdateItinerary } from "@/lib/itineraryQueries";
import { Button, buttonVariants } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";

type Props = {
  tripId: number;
  days: string[];
  /** 날짜별 일정 id. 다른 날로 옮길 때 그날 맨 뒤 항목을 찾는 데 쓴다 */
  columns: Record<string, number[]>;
  item: ItineraryItem | undefined;
  onClose: () => void;
};

/**
 * 일정 하나 고치기: 날짜(그날 맨 뒤로), 시간, 메모, (직접 적은 일정이면) 이름·지도 위치, 일정에서 빼기.
 * 휴대폰 폭에 맞춰 칸을 위아래로 쌓아 가로로 넘치지 않게 한다.
 */
export function ItemDrawer({ item, onClose, ...rest }: Props) {
  return (
    <Drawer open={item !== undefined} onOpenChange={(open) => !open && onClose()}>
      <DrawerContent>
        {/* 다른 항목을 열면 폼을 새로 만든다(key) */}
        {item ? <ItemForm key={item.id} item={item} onClose={onClose} {...rest} /> : null}
      </DrawerContent>
    </Drawer>
  );
}

function ItemForm({ tripId, days, columns, item, onClose }: Props & { item: ItineraryItem }) {
  const qc = useQueryClient();
  const move = useMoveItinerary(tripId);
  const update = useUpdateItinerary(tripId);
  const del = useDeleteItinerary(tripId);
  const locate = useLocateItinerary(tripId);

  /**
   * 고치기 시작한 순간의 항목(특히 version). 그사이 실시간으로 목록이 바뀌어도 이 값으로 저장해야
   * 다른 사람이 먼저 고친 것을 모르고 덮어쓰지 않는다(서버가 409로 알려 준다).
   */
  const [base, setBase] = useState(item);
  const [day, setDay] = useState(item.dayDate);
  const [time, setTime] = useState(item.startTime ?? "");
  const [memo, setMemo] = useState(item.memo ?? "");
  const [title, setTitle] = useState(item.title ?? "");
  const saving = move.isPending || update.isPending;
  const isCustom = item.place === null;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      let current = base;
      if (day !== base.dayDate) {
        const target = (columns[day] ?? []).filter((id) => id !== base.id);
        const all = await move.moveAsync({ item: base, dayDate: day, afterItemId: target.at(-1) ?? null });
        current = all.find((i) => i.id === base.id) ?? current;
      }
      const changed =
        (time || null) !== base.startTime || (memo.trim() || null) !== base.memo || (isCustom && title.trim() !== base.title);
      if (changed) {
        await update.mutateAsync({
          item: current,
          startTime: time || null,
          memo: memo.trim() || null,
          title: isCustom ? title.trim() : null,
        });
      }
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        // 입력한 내용은 그대로 두고, 기준을 서버의 최신 항목으로 바꾼다 → 확인 후 다시 저장하면 반영된다.
        // (화면의 목록은 아직 다시 불러오기 전일 수 있어 서버에서 직접 받는다)
        const latest = (
          await qc.fetchQuery({ queryKey: itineraryKey(tripId), queryFn: () => fetchItinerary(tripId), staleTime: 0 })
        ).find((i) => i.id === base.id);
        if (!latest) {
          toast.error("다른 사람이 이 일정을 뺐어요");
          onClose();
          return;
        }
        // 내가 고친 칸은 그대로 두고, 손대지 않은 칸은 최신 값으로 바꾼다.
        // (안 그러면 열어 둘 때의 빈 메모로 다시 저장해, 다른 사람이 쓴 메모를 지워 버린다)
        if (time === (base.startTime ?? "")) setTime(latest.startTime ?? "");
        if (memo === (base.memo ?? "")) setMemo(latest.memo ?? "");
        if (title === (base.title ?? "")) setTitle(latest.title ?? "");
        if (day === base.dayDate) setDay(latest.dayDate);
        setBase(latest);
        toast.error("다른 사람이 먼저 고쳤어요. 바뀐 내용을 확인하고 다시 저장해 주세요");
      } else {
        toast.error("저장하지 못했어요");
      }
    }
  }

  function clearLocation() {
    locate.mutate(
      { item: base, location: null },
      {
        onSuccess: (updated) => {
          setBase(updated);
          toast("지도 위치를 뺐어요");
        },
        onError: () => toast.error("위치를 빼지 못했어요"),
      },
    );
  }

  function remove() {
    del.mutate(item, {
      onSuccess: () => {
        toast(`"${itemName(item)}"을(를) 일정에서 뺐어요`);
        onClose();
      },
      onError: () => toast.error("빼지 못했어요"),
    });
  }

  return (
    <form onSubmit={onSubmit} className="mx-auto flex w-full max-w-md min-w-0 flex-col overflow-x-hidden">
      <DrawerHeader className="px-5 pt-5 pb-6">
        <DrawerTitle className="break-keep">{itemName(item)}</DrawerTitle>
      </DrawerHeader>
      <div className="flex min-w-0 flex-col gap-5 px-5 pb-2">
        {isCustom ? (
          <div className="flex flex-col gap-2">
            <Label htmlFor="item-title">이름</Label>
            <Input id="item-title" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} />
          </div>
        ) : null}

        {/* 날짜·시간: 반씩 나누되 칸이 내용보다 좁아질 수 있게(min-w-0) → 가로로 넘치지 않는다 */}
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,8rem)] gap-3">
          <div className="flex min-w-0 flex-col gap-2">
            <Label htmlFor="item-day">날짜</Label>
            <NativeSelect id="item-day" value={day} onChange={(e) => setDay(e.target.value)} className="w-full min-w-0">
              {days.map((d, i) => (
                <NativeSelectOption key={d} value={d}>
                  {i + 1}일차 · {formatDay(d)}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          <div className="flex min-w-0 flex-col gap-2">
            <Label htmlFor="item-time">시간 (선택)</Label>
            <Input id="item-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} className="w-full min-w-0" />
          </div>
        </div>
        {day !== base.dayDate ? <p className="-mt-3 text-xs text-muted-foreground">그날 일정의 맨 뒤로 옮겨요.</p> : null}

        {isCustom ? (
          <div className="flex flex-col gap-2">
            <Label>지도 위치</Label>
            {base.location ? (
              <div className="flex min-w-0 items-center gap-2.5 rounded-xl bg-muted px-3 py-2.5">
                <MapPinIcon className="size-4 shrink-0 text-primary" />
                <span className="min-w-0 flex-1 text-sm break-keep">{base.location.address ?? "지도에서 고른 위치"}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={clearLocation}
                  disabled={locate.isPending}
                  aria-label="지도 위치 빼기"
                >
                  {locate.isPending ? <Spinner /> : <MapPinOffIcon />}
                </Button>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">위치를 넣으면 동선 지도에 번호로 표시돼요.</p>
            )}
            <Link
              href={`/trips/${tripId}/itinerary/find?item=${item.id}`}
              className={buttonVariants({ variant: "outline", className: "w-full" })}
            >
              <MapPinnedIcon /> {base.location ? "지도에서 위치 다시 찾기" : "지도에서 주소 찾기"}
            </Link>
          </div>
        ) : null}

        <div className="flex flex-col gap-2">
          <Label htmlFor="item-memo">메모 (선택)</Label>
          <textarea
            id="item-memo"
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            maxLength={500}
            rows={3}
            placeholder="예) 오픈 30분 전 도착, 현금만 받음"
            className="w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-2 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          />
        </div>
      </div>
      <DrawerFooter className="gap-2 px-5 pt-4">
        <Button type="submit" size="lg" className="w-full" disabled={saving || (isCustom && !title.trim())}>
          {saving ? <Spinner /> : null} 저장
        </Button>
        <Button type="button" variant="ghost" className="w-full text-destructive" onClick={remove} disabled={del.isPending}>
          <Trash2Icon /> 일정에서 빼기
        </Button>
      </DrawerFooter>
    </form>
  );
}
