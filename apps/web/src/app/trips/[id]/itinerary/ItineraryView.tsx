"use client";

import { useState, type FormEvent } from "react";
import dynamic from "next/dynamic";
import { CalendarPlusIcon, ListIcon, MapIcon, PlusIcon } from "lucide-react";
import { toast } from "sonner";
import { ApiError, type Place } from "@/lib/api";
import { daysBetween, formatDateRange } from "@/lib/format";
import { useItinerary } from "@/lib/itineraryQueries";
import { categoryOf } from "@/lib/places";
import { cn } from "@/lib/utils";
import { usePlaces } from "@/lib/placeQueries";
import { useUpdateTripDates } from "@/lib/tripQueries";
import { DateRangePicker } from "@/components/DateRangePicker";
import { Button } from "@/components/ui/button";
import { PlacePhoto } from "@/components/PlacePhoto";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { useCurrentTrip } from "../TripContext";
import { AddItemDrawer, type AddTarget } from "./AddItemDrawer";
import { ItineraryBoard } from "./ItineraryBoard";

/** 동선 지도는 무거워서(MapLibre) 펼칠 때만 불러온다. 서버에서는 그리지 않는다(브라우저 전용) */
const RouteView = dynamic(() => import("./RouteView").then((m) => m.RouteView), {
  ssr: false,
  loading: () => <Skeleton className="mt-4 h-80 w-full rounded-lg" />,
});

/**
 * 일정 탭
 * - 위: 확정됐지만 아직 일정에 없는 장소 → 날짜를 골라 넣는다
 * - 아래: 왼쪽 날짜 줄 + 오른쪽 그날 일정. 손잡이를 위아래로 끌어 순서·날짜를 바꾸고, 누르면 시간·메모를 고친다
 * - 여행 날짜가 없으면: 총무는 여기서 정하고, 멤버는 안내를 본다
 */
export function ItineraryView() {
  const trip = useCurrentTrip();
  const isOrganizer = trip.myRole === "organizer";
  const { data: items } = useItinerary(trip.id);
  const { data: places } = usePlaces(trip.id);
  const [editingDates, setEditingDates] = useState(false);
  const [addTarget, setAddTarget] = useState<AddTarget | null>(null);
  // 목록(끌어서 순서 바꾸기) / 동선 지도. routeDay: 날짜 칸의 "동선"을 눌러 들어오면 그날부터
  const [view, setView] = useState<"list" | "map">("list");
  const [routeDay, setRouteDay] = useState<string | undefined>();

  const hasDates = Boolean(trip.startDate && trip.endDate);
  const days = hasDates ? daysBetween(trip.startDate!, trip.endDate!) : [];
  const scheduled = new Set(items?.flatMap((i) => (i.place ? [i.place.id] : [])) ?? []);
  const unscheduled = places?.filter((p) => p.status === "confirmed" && !scheduled.has(p.id)) ?? [];

  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold">일정</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {[trip.title, formatDateRange(trip.startDate, trip.endDate)].filter(Boolean).join(" · ")}
          </p>
        </div>
        {isOrganizer && hasDates && !editingDates ? (
          <Button variant="ghost" size="sm" onClick={() => setEditingDates(true)}>
            기간 바꾸기
          </Button>
        ) : null}
      </div>

      {!hasDates || editingDates ? (
        isOrganizer ? (
          <TripDatesForm tripId={trip.id} onDone={() => setEditingDates(false)} canCancel={hasDates} />
        ) : (
          <p className="mt-6 rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            총무가 여행 날짜를 정하면
            <br />
            날짜별 일정을 짤 수 있어요.
          </p>
        )
      ) : null}

      {hasDates ? (
        <>
          {unscheduled.length > 0 ? (
            <section className="mt-6" aria-labelledby="unscheduled-title">
              <h2 id="unscheduled-title" className="text-sm font-semibold text-muted-foreground">
                일정에 넣을 곳 {unscheduled.length}
              </h2>
              <ul className="mt-2 flex flex-col gap-2">
                {unscheduled.map((place) => (
                  <UnscheduledPlace key={place.id} place={place} onAdd={() => setAddTarget({ kind: "place", place })} />
                ))}
              </ul>
            </section>
          ) : null}

          {items !== undefined && items.length > 0 ? (
            <div className="mt-6 grid grid-cols-2 rounded-lg bg-muted p-1" role="tablist" aria-label="일정 보기 방식">
              {(["list", "map"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  role="tab"
                  aria-selected={view === v}
                  onClick={() => {
                    setRouteDay(undefined);
                    setView(v);
                  }}
                  className={cn(
                    "flex h-9 items-center justify-center gap-1.5 rounded-md text-sm",
                    view === v ? "bg-background font-semibold shadow-sm" : "text-muted-foreground",
                  )}
                >
                  {v === "list" ? <ListIcon className="size-4" /> : <MapIcon className="size-4" />}
                  {v === "list" ? "목록" : "동선 지도"}
                </button>
              ))}
            </div>
          ) : null}

          {items !== undefined && view === "map" && items.length > 0 ? (
            <RouteView key={routeDay ?? "auto"} tripId={trip.id} days={days} items={items} initialDay={routeDay} />
          ) : items === undefined ? (
            <div className="mt-6 flex flex-col gap-2" aria-busy="true" aria-label="일정 불러오는 중">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-16 w-full rounded-lg" />
              ))}
            </div>
          ) : (
            <ItineraryBoard
              tripId={trip.id}
              days={days}
              items={items}
              onAddCustom={(day) => setAddTarget({ kind: "custom", day })}
              onShowRoute={(day) => {
                setRouteDay(day);
                setView("map");
              }}
            />
          )}

          {items !== undefined && items.length === 0 && unscheduled.length === 0 ? (
            <p className="mt-4 text-center text-sm text-muted-foreground">
              후보·투표 탭에서 장소를 확정하면 여기서 날짜별로 배치할 수 있어요.
            </p>
          ) : null}
        </>
      ) : null}

      <AddItemDrawer tripId={trip.id} days={days} target={addTarget} unscheduled={unscheduled} onClose={() => setAddTarget(null)} />
    </>
  );
}

function UnscheduledPlace({ place, onAdd }: { place: Place; onAdd: () => void }) {
  const { icon: Icon, label } = categoryOf(place.category);
  return (
    <li className="flex items-center gap-3 rounded-lg border border-dashed border-primary/40 bg-accent/30 px-3 py-2">
      <PlacePhoto googlePlaceId={place.googlePlaceId} className="size-10" />
      <Icon className="size-4 shrink-0 text-muted-foreground" aria-label={label} />
      <span className="min-w-0 flex-1 truncate text-sm font-semibold">{place.name}</span>
      <Button variant="outline" size="sm" onClick={onAdd} aria-label={`${place.name} 일정에 넣기`}>
        <CalendarPlusIcon /> 날짜 고르기
      </Button>
    </li>
  );
}

/** 총무: 여행 날짜 정하기·바꾸기 */
function TripDatesForm({ tripId, onDone, canCancel }: { tripId: number; onDone: () => void; canCancel: boolean }) {
  const update = useUpdateTripDates(tripId);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const startDate = form.get("startDate") as string;
    const endDate = form.get("endDate") as string;
    if (!startDate || !endDate) {
      toast.error("가는 날과 오는 날을 골라 주세요");
      return;
    }
    try {
      await update.mutateAsync({ startDate, endDate });
      toast.success("여행 날짜를 정했어요");
      onDone();
    } catch (err) {
      // 409: 줄인 기간 밖에 일정이 남아 있음. 서버가 몇 개인지 알려 주지만 지금 apiFetch는 본문을 읽지 않는다
      toast.error(err instanceof ApiError && err.status === 409 ? "그 기간 밖에 일정이 있어요. 먼저 옮기거나 빼 주세요" : "날짜를 정하지 못했어요");
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
      <p className="text-sm font-semibold">여행 기간</p>
      <DateRangePicker id="trip-dates" />
      <div className="flex gap-2">
        {canCancel ? (
          <Button type="button" variant="outline" className="flex-1" onClick={onDone}>
            취소
          </Button>
        ) : null}
        <Button type="submit" className="flex-1" disabled={update.isPending}>
          {update.isPending ? <Spinner /> : <PlusIcon />} 날짜 정하기
        </Button>
      </div>
    </form>
  );
}
