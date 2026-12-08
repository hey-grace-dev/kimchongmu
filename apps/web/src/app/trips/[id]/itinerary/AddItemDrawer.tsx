"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ApiError, type Place } from "@/lib/api";
import { formatDay } from "@/lib/format";
import { useAddItinerary } from "@/lib/itineraryQueries";
import Link from "next/link";
import { MapIcon, PlusIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { PlacePhoto } from "@/components/PlacePhoto";
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";

/** 무엇을 넣을지: 확정된 장소(날짜를 고른다) 또는 직접 적는 일정(날짜는 정해져 있다) */
export type AddTarget = { kind: "place"; place: Place } | { kind: "custom"; day: string };

export function AddItemDrawer({
  tripId,
  days,
  target,
  unscheduled = [],
  onClose,
}: {
  tripId: number;
  days: string[];
  target: AddTarget | null;
  /** 확정됐지만 아직 일정에 없는 장소. 날짜 줄에서 "추가"를 누르면 여기서 바로 고를 수 있다 */
  unscheduled?: Place[];
  onClose: () => void;
}) {
  const add = useAddItinerary(tripId);
  const [title, setTitle] = useState("");

  function done() {
    setTitle("");
    onClose();
  }

  function addPlace(place: Place, day: string) {
    add.mutate(
      { placeId: place.id, dayDate: day },
      {
        onSuccess: () => {
          toast.success(`${place.name} · ${formatDay(day)}에 넣었어요`);
          done();
        },
        onError: (e) =>
          toast.error(e instanceof ApiError && e.status === 409 ? "이미 일정에 있거나 확정이 풀린 장소예요" : "일정에 넣지 못했어요"),
      },
    );
  }

  function addCustom(e: FormEvent<HTMLFormElement>, day: string) {
    e.preventDefault();
    if (!title.trim()) return;
    add.mutate(
      { title: title.trim(), dayDate: day },
      { onSuccess: done, onError: () => toast.error("일정에 넣지 못했어요") },
    );
  }

  return (
    <Drawer open={target !== null} onOpenChange={(open) => !open && done()}>
      <DrawerContent>
        <div className="mx-auto flex w-full max-w-md flex-col">
          {target?.kind === "place" ? (
            <>
              <DrawerHeader className="px-5 pt-5 pb-5">
                <DrawerTitle>{target.place.name}</DrawerTitle>
                <DrawerDescription>어느 날에 갈까요? 그날 일정의 맨 뒤에 들어가요.</DrawerDescription>
              </DrawerHeader>
              <ul className="flex flex-col gap-2 px-5 pb-6">
                {days.map((day, index) => (
                  <li key={day}>
                    <Button
                      variant="outline"
                      className="h-12 w-full justify-start"
                      disabled={add.isPending}
                      onClick={() => addPlace(target.place, day)}
                    >
                      <span className="font-semibold">{index + 1}일차</span>
                      <span className="text-muted-foreground">{formatDay(day)}</span>
                    </Button>
                  </li>
                ))}
              </ul>
            </>
          ) : target?.kind === "custom" ? (
            <form onSubmit={(e) => addCustom(e, target.day)}>
              <DrawerHeader className="px-5 pt-5 pb-6">
                <DrawerTitle>{formatDay(target.day)}에 일정 추가</DrawerTitle>
                <DrawerDescription>확정한 장소를 고르거나, 지도에서 찾거나, 직접 적어요. 그날 맨 뒤에 들어가요.</DrawerDescription>
              </DrawerHeader>
              <div className="flex min-w-0 flex-col gap-5 px-5 pb-2">
              {unscheduled.length > 0 ? (
                <div>
                  <p className="text-xs font-semibold text-muted-foreground">확정한 장소에서 고르기</p>
                  <ul className="mt-2.5 flex max-h-56 flex-col gap-2 overflow-y-auto">
                    {unscheduled.map((place) => (
                      <li key={place.id}>
                        <button
                          type="button"
                          disabled={add.isPending}
                          onClick={() => addPlace(place, target.day)}
                          className="flex w-full items-center gap-3 rounded-lg border border-border p-2 text-left hover:border-primary/40 disabled:opacity-50"
                        >
                          <PlacePhoto googlePlaceId={place.googlePlaceId} place={place} className="size-10" />
                          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{place.name}</span>
                          <PlusIcon className="mr-1 size-4 shrink-0 text-primary" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {/* 새 장소는 지도에서 찾아 바로 넣는다 (지도가 화면 가득 펼쳐진 찾기 화면으로) */}
              <div>
                <Link
                  href={`/trips/${tripId}/itinerary/find?day=${target.day}`}
                  onClick={done}
                  className={buttonVariants({ variant: "outline", className: "h-11 w-full" })}
                >
                  <MapIcon /> 지도에서 장소 찾기
                </Link>
              </div>
              <div className="flex flex-col gap-2.5">
                <Label htmlFor="custom-title">직접 적기</Label>
                <Input
                  id="custom-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  maxLength={200}
                  placeholder="예) 공항에서 호텔로 이동"
                />
              </div>
              </div>
              <DrawerFooter className="px-5 pt-5">
                <Button type="submit" size="lg" className="w-full" disabled={add.isPending || !title.trim()}>
                  {add.isPending ? <Spinner /> : null} 추가하기
                </Button>
              </DrawerFooter>
            </form>
          ) : null}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
