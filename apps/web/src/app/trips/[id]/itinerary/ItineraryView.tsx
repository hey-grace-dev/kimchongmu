"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { CalendarDaysIcon, CalendarPlusIcon, ListIcon, MapIcon, SunIcon } from "lucide-react";
import { type Place } from "@/lib/api";
import { daysBetween, formatDateRange, todayIso } from "@/lib/format";
import { useItinerary } from "@/lib/itineraryQueries";
import { categoryOf } from "@/lib/places";
import { cn } from "@/lib/utils";
import { usePlaces } from "@/lib/placeQueries";
import { Button, buttonVariants } from "@/components/ui/button";
import { PlacePhoto } from "@/components/PlacePhoto";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTabSwipe } from "@/components/useTabSwipe";
import { useCurrentTrip } from "../TripContext";
import { EditDatesDrawer } from "../TripEditDrawers";
import { AddItemDrawer, type AddTarget } from "./AddItemDrawer";
import { ItineraryBoard } from "./ItineraryBoard";

/** 동선 지도는 무거워서(MapLibre) 펼칠 때만 불러온다. 서버에서는 그리지 않는다(브라우저 전용) */
const RouteView = dynamic(() => import("./RouteView").then((m) => m.RouteView), {
  ssr: false,
  loading: () => <Skeleton className="mt-4 h-80 w-full rounded-lg" />,
});

/** 일정 보기 방식: 목록(끌어서 순서 바꾸기) / 동선 지도 */
const VIEWS = ["list", "map"] as const;
type View = (typeof VIEWS)[number];

/**
 * 일정 탭
 * - 위: 확정됐지만 아직 일정에 없는 장소 → 날짜를 골라 넣는다
 * - 아래: 왼쪽 날짜 줄 + 오른쪽 그날 일정. 손잡이를 위아래로 끌어 순서·날짜를 바꾸고, 누르면 시간·메모를 고친다
 * - 여행 날짜가 없으면: 총무는 여기서 정하고, 멤버는 안내를 본다 (기간 바꾸기는 여행 홈 제목 밑 기간을 누른다)
 * - 오른쪽 위 "당일 모드": 여행 중 한 손으로 보는 오늘 일정 (아래 탭에서는 일정 탭에 묶여 있다)
 */
export function ItineraryView() {
  const trip = useCurrentTrip();
  const isOrganizer = trip.myRole === "organizer";
  const { data: items } = useItinerary(trip.id);
  const { data: places } = usePlaces(trip.id);
  const [editingDates, setEditingDates] = useState(false);
  const [addTarget, setAddTarget] = useState<AddTarget | null>(null);
  // 목록(끌어서 순서 바꾸기) / 동선 지도. routeDay: 날짜 칸의 "동선"을 눌러 들어오면 그날부터
  const [view, setView] = useState<View>("list");
  const [routeDay, setRouteDay] = useState<string | undefined>();
  const swipe = useTabSwipe(VIEWS, view, (v) => {
    setRouteDay(undefined);
    setView(v);
  });

  const hasDates = Boolean(trip.startDate && trip.endDate);
  const today = todayIso();
  const duringTrip = hasDates && trip.startDate! <= today && today <= trip.endDate!;
  const days = hasDates ? daysBetween(trip.startDate!, trip.endDate!) : [];
  const scheduled = new Set(items?.flatMap((i) => (i.place ? [i.place.id] : [])) ?? []);
  const unscheduled = places?.filter((p) => p.status === "confirmed" && !scheduled.has(p.id)) ?? [];

  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold">일정</h1>
          <p className="mt-1 text-sm break-keep text-muted-foreground">
            {[trip.title, formatDateRange(trip.startDate, trip.endDate)].filter(Boolean).join(" · ")}
          </p>
        </div>
        {hasDates ? (
          // 당일 모드는 일정의 "오늘 보기"다. 여행 중에는 살구색으로 눈에 띄게
          <Link
            href={`/trips/${trip.id}/today`}
            className={cn(
              buttonVariants({ variant: duringTrip ? "default" : "outline", size: "sm" }),
              "shrink-0",
              duringTrip && "bg-point text-on-point hover:bg-point/90",
            )}
          >
            <SunIcon /> 당일 모드
          </Link>
        ) : null}
      </div>

      {!hasDates ? (
        isOrganizer ? (
          <div className="mt-6 rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            여행 날짜를 정하면 날짜별로 일정을 짤 수 있어요.
            <div className="mt-4">
              <Button size="sm" onClick={() => setEditingDates(true)}>
                <CalendarDaysIcon /> 여행 기간 정하기
              </Button>
            </div>
          </div>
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
            <Tabs
              value={view}
              onValueChange={(v) => {
                setRouteDay(undefined);
                setView(v as View);
              }}
              className="mt-6"
            >
              <TabsList aria-label="일정 보기 방식" className="h-10 w-full">
                <TabsTrigger value="list">
                  <ListIcon /> 목록
                </TabsTrigger>
                <TabsTrigger value="map">
                  <MapIcon /> 지도
                </TabsTrigger>
              </TabsList>
            </Tabs>
          ) : null}

          {/* 휴대폰에서는 내용을 좌우로 밀어도 목록·지도가 넘어간다 (지도·카드·손잡이 위에서 시작한 손짓은 제외) */}
          <div {...swipe} key={view} className="animate-in duration-200 fade-in">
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
          </div>

          {items !== undefined && items.length === 0 && unscheduled.length === 0 ? (
            <p className="mt-4 text-center text-sm text-muted-foreground">
              후보·투표 탭에서 장소를 확정하면 여기서 날짜별로 배치할 수 있어요.
            </p>
          ) : null}
        </>
      ) : null}

      <EditDatesDrawer open={editingDates} onOpenChange={setEditingDates} />
      <AddItemDrawer tripId={trip.id} days={days} target={addTarget} unscheduled={unscheduled} onClose={() => setAddTarget(null)} />
    </>
  );
}

function UnscheduledPlace({ place, onAdd }: { place: Place; onAdd: () => void }) {
  const { icon: Icon, label } = categoryOf(place.category);
  return (
    <li className="flex items-center gap-3 rounded-lg border border-dashed border-primary/40 bg-accent/30 px-3 py-2">
      <PlacePhoto googlePlaceId={place.googlePlaceId} place={place} className="size-10" />
      <Icon className="size-4 shrink-0 text-muted-foreground" aria-label={label} />
      <span className="min-w-0 flex-1 truncate text-sm font-semibold">{place.name}</span>
      <Button variant="outline" size="sm" onClick={onAdd} aria-label={`${place.name} 일정에 넣기`}>
        <CalendarPlusIcon /> 날짜 고르기
      </Button>
    </li>
  );
}
