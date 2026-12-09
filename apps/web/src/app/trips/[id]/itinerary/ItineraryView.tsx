"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { CalendarDaysIcon, ChevronRightIcon, Maximize2Icon, SunIcon } from "lucide-react";
import { type Place } from "@/lib/api";
import { daysBetween, formatDateRangeShort, formatDay, todayIso } from "@/lib/format";
import { useItinerary } from "@/lib/itineraryQueries";
import { usePlaces } from "@/lib/placeQueries";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { PlacePhoto } from "@/components/PlacePhoto";
import { Skeleton } from "@/components/ui/skeleton";
import { useTabSwipe } from "@/components/useTabSwipe";
import { formatDistance } from "@/components/map/useMapLibre";
import { useCurrentTrip } from "../TripContext";
import { LazyEditDatesDrawer } from "../LazyEditDrawers";
import { AddItemDrawer, type AddTarget } from "./AddItemDrawer";
import { ItineraryBoard } from "./ItineraryBoard";
import { ALL, dayColor, pathLength, stopsOf } from "./routePlan";
import { FullscreenMap, ReorderButton, RouteActions, RouteMap } from "./RouteView";

/**
 * 일정 탭 (시안 3: 지도 먼저 + 아래 시트)
 * - 위: 화면 폭 가득 지도. 고른 날의 장소를 번호 핀과 점선으로 잇는다. 왼쪽 위 제목 카드, 왼쪽 아래 당일 모드
 * - 아래: 지도 위로 겹쳐 올라오는 흰 시트
 *   일정에 넣을 곳(확정됐지만 아직 일정에 없는 곳) → 날짜 칩(전체 / 1일차 …) → 그날 목록(번호·거리·도보 시간, 끌어서 순서 바꾸기)
 *   → 이날 일정 추가 → 더 짧은 순서 제안·구글 지도 길찾기
 * - "전체"를 고르면 지도에 모든 날을 날짜별 색으로, 목록은 날짜 줄로 (다른 날로 끌어 옮기기)
 * - 시트의 목록을 좌우로 밀면 옆 날짜로 (지도 위에서 민 건 지도 옮기기)
 * - 여행 날짜가 없으면: 총무는 여기서 정하고, 멤버는 안내를 본다
 */
export function ItineraryView() {
  const trip = useCurrentTrip();
  const isOrganizer = trip.myRole === "organizer";
  const { data: items } = useItinerary(trip.id);
  const { data: places } = usePlaces(trip.id);
  const [editingDates, setEditingDates] = useState(false);
  const [addTarget, setAddTarget] = useState<AddTarget | null>(null);
  const [full, setFull] = useState(false);

  const hasDates = Boolean(trip.startDate && trip.endDate);
  const today = todayIso();
  const duringTrip = hasDates && trip.startDate! <= today && today <= trip.endDate!;
  const days = useMemo(() => (hasDates ? daysBetween(trip.startDate!, trip.endDate!) : []), [hasDates, trip.startDate, trip.endDate]);
  // 처음 보는 날: 여행 중이면 오늘, 아니면 1일차
  const [picked, setDay] = useState<string>(() => (duringTrip ? today : (days[0] ?? ALL)));
  const day = picked === ALL || days.includes(picked) ? picked : (days[0] ?? ALL);
  const swipe = useTabSwipe([ALL, ...days], day, setDay);

  const scheduled = new Set(items?.flatMap((i) => (i.place ? [i.place.id] : [])) ?? []);
  // 일정을 아직 못 받았으면 비워 둔다 (안 그러면 확정한 곳이 모두 "넣을 곳"으로 잠깐 보였다 사라진다)
  const unscheduled = items === undefined ? [] : (places?.filter((p) => p.status === "confirmed" && !scheduled.has(p.id)) ?? []);

  const routes = useMemo(
    () => days.map((d, i) => ({ day: d, index: i, color: dayColor(i), label: `${i + 1}일차`, ...stopsOf(items ?? [], d) })),
    [items, days],
  );
  const current = day === ALL ? null : routes.find((r) => r.day === day);
  // 지도가 렌더마다 다시 맞춰지지 않게, 고른 날이나 일정이 바뀔 때만 새로 만든다
  const shown = useMemo(() => (current ? [current] : routes.filter((r) => r.stops.length > 0)), [current, routes]);
  const center = trip.lat != null && trip.lng != null ? { lat: trip.lat, lng: trip.lng } : undefined;
  const dayItems = items?.filter((i) => i.dayDate === day).length ?? 0;

  const chips = (
    <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1" role="tablist" aria-label="날짜 고르기">
      <DayChip selected={day === ALL} onClick={() => setDay(ALL)}>
        전체
      </DayChip>
      {routes.map((r) => (
        <DayChip key={r.day} selected={r.day === day} onClick={() => setDay(r.day)}>
          {r.label} · {formatDay(r.day).replace(/\(.*\)/, "").trim()}
        </DayChip>
      ))}
    </div>
  );

  if (!hasDates) {
    return (
      <>
        <section className="relative -mx-5 -mt-6 bg-hero px-5 pt-7 pb-14 text-on-hero">
          <p className="text-sm text-on-hero/75">{trip.title}</p>
          <h1 className="mt-1 text-[26px] font-extrabold">일정</h1>
        </section>
        <Sheet>
          {isOrganizer ? (
            <div className="rounded-2xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
              여행 날짜를 정하면 날짜별로 일정을 짤 수 있어요.
              <div className="mt-4">
                <Button size="sm" onClick={() => setEditingDates(true)}>
                  <CalendarDaysIcon /> 여행 기간 정하기
                </Button>
              </div>
            </div>
          ) : (
            <p className="rounded-2xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
              총무가 여행 날짜를 정하면
              <br />
              날짜별 일정을 짤 수 있어요.
            </p>
          )}
        </Sheet>
        <LazyEditDatesDrawer open={editingDates} onOpenChange={setEditingDates} />
      </>
    );
  }

  return (
    <>
      {/* 위: 화면 폭 가득 지도. 레이아웃 여백(px-5, pt-6)을 넘어 끝까지 */}
      <section className="relative -mx-5 -mt-6 h-[320px] bg-primary-soft" aria-labelledby="itinerary-title">
        {items !== undefined ? (
          <RouteMap
            key={day}
            routes={shown}
            center={center}
            bare
            className="h-full"
            padding={{ top: 96, left: 40, right: 40, bottom: 56 }}
          />
        ) : null}
        {/* 오른쪽 위는 지도 확대·내 위치 버튼 자리라 비워 둔다 */}
        <div className="pointer-events-auto absolute top-4 left-4 max-w-[calc(100%-5rem)] rounded-2xl bg-hero px-3.5 py-2.5 text-on-hero shadow-lg shadow-primary/25">
          <p className="truncate text-[11px] text-on-hero/75">
            {trip.title} · {formatDateRangeShort(trip.startDate, trip.endDate)}
          </p>
          <h1 id="itinerary-title" className="text-lg leading-tight font-extrabold">
            일정{current ? ` · ${current.label}` : " · 전체"}
          </h1>
        </div>
        <Link
          href={`/trips/${trip.id}/today`}
          className={cn(
            "absolute bottom-10 left-3 inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-bold shadow-md",
            // 여행 중에는 살구색으로 눈에 띄게
            duringTrip ? "bg-point text-white" : "bg-background text-primary",
          )}
        >
          <SunIcon className="size-4" /> 당일 모드
        </Link>
        <button
          type="button"
          onClick={() => setFull(true)}
          aria-label="지도 전체화면으로 보기"
          className="absolute right-3 bottom-10 flex size-10 items-center justify-center rounded-full bg-background text-primary shadow-md"
        >
          <Maximize2Icon className="size-4" />
        </button>
      </section>

      <Sheet>
        {unscheduled.length > 0 ? <UnscheduledCard places={unscheduled} onPick={(place) => setAddTarget({ kind: "place", place })} /> : null}

        <div className={cn(unscheduled.length > 0 && "mt-5")}>{chips}</div>

        <div className="mt-4 flex items-center justify-between gap-2">
          <h2 className="text-[19px] font-extrabold">
            {current ? formatDay(current.day) : "전체 일정"}{" "}
            {items !== undefined ? <span className="text-point">{current ? `${dayItems}곳` : `${items.length}곳`}</span> : null}
          </h2>
          {current && items !== undefined ? (
            <ReorderButton tripId={trip.id} day={current.day} dayLabel={current.label} stops={current.stops} items={items} />
          ) : null}
        </div>
        {current && current.stops.length > 1 ? (
          <p className="mt-1 text-xs text-muted-foreground">직선 {formatDistance(pathLength(current.stops))}</p>
        ) : null}
        {current && current.missing > 0 ? (
          <p className="mt-1 text-xs text-muted-foreground">위치가 없는 일정 {current.missing}개는 지도에 없어요.</p>
        ) : null}

        {/* 휴대폰에서 목록을 좌우로 밀면 옆 날짜로 (카드·손잡이 위에서 시작한 손짓은 제외) */}
        <div key={day} {...swipe} className="animate-in duration-200 fade-in">
          {items === undefined ? (
            <div className="mt-4 flex flex-col gap-2" aria-busy="true" aria-label="일정 불러오는 중">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-16 w-full rounded-xl" />
              ))}
            </div>
          ) : (
            <ItineraryBoard
              tripId={trip.id}
              days={days}
              items={items}
              focusDay={current ? current.day : undefined}
              onAddCustom={(d) => setAddTarget({ kind: "custom", day: d })}
              onShowRoute={setDay}
            />
          )}
          {current && items !== undefined ? <RouteActions stops={current.stops} /> : null}
        </div>

        {items !== undefined && items.length === 0 && unscheduled.length === 0 ? (
          <p className="mt-4 text-center text-sm text-muted-foreground">장소 탭에서 후보를 확정하면 여기서 날짜별로 배치할 수 있어요.</p>
        ) : null}
      </Sheet>

      {items !== undefined ? (
        <FullscreenMap
          open={full}
          onClose={() => setFull(false)}
          chips={chips}
          routes={shown}
          items={items}
          days={routes}
          day={current?.day ?? null}
        />
      ) : null}
      <AddItemDrawer
        tripId={trip.id}
        days={days}
        target={addTarget}
        unscheduled={unscheduled}
        onClose={() => setAddTarget(null)}
      />
    </>
  );
}

/** 지도·남색 머리 위로 둥글게 겹쳐 올라오는 흰 시트 */
function Sheet({ children }: { children: ReactNode }) {
  return (
    <div className="relative z-10 -mx-5 -mt-6 flex flex-1 flex-col rounded-t-3xl bg-background px-5 pt-3">
      <span aria-hidden className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-border" />
      {children}
    </div>
  );
}

function DayChip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      onClick={onClick}
      className={cn(
        "shrink-0 rounded-full px-3.5 py-2 text-sm font-bold transition-colors",
        selected ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted/70",
      )}
    >
      {children}
    </button>
  );
}

/** 확정됐지만 아직 일정에 없는 곳. 누르면 날짜를 골라 넣는다 (첫 화면 "지금 할 일"과 같은 살구색 카드) */
function UnscheduledCard({ places, onPick }: { places: Place[]; onPick: (place: Place) => void }) {
  return (
    <section aria-labelledby="unscheduled-title" className="rounded-2xl bg-point-soft p-3.5">
      <h2 id="unscheduled-title" className="text-xs font-bold text-point-strong">
        일정에 넣을 곳 {places.length}
      </h2>
      <ul className="mt-2.5 flex flex-wrap gap-2">
        {places.map((place) => (
          <li key={place.id}>
            <button
              type="button"
              onClick={() => onPick(place)}
              aria-label={`${place.name} 일정에 넣기`}
              className="flex items-center gap-1.5 rounded-full bg-background py-1 pr-2.5 pl-1 text-sm font-bold shadow-xs hover:bg-background/80"
            >
              <PlacePhoto googlePlaceId={place.googlePlaceId} place={place} className="size-7 rounded-full" />
              {place.name}
              <ChevronRightIcon className="size-3.5 text-muted-foreground" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
