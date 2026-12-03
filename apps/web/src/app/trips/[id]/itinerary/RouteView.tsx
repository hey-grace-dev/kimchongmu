"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FootprintsIcon, NavigationIcon, ShuffleIcon, TrainFrontIcon } from "lucide-react";
import { toast } from "sonner";
import { itemName, type ItineraryItem } from "@/lib/api";
import { googleDirectionsUrl } from "@/lib/directions";
import { formatDay } from "@/lib/format";
import { useMoveItinerary } from "@/lib/itineraryQueries";
import { cn } from "@/lib/utils";
import { distanceMeters, formatDistance, pinElement, useMapLibre, walkMinutes, type LatLng } from "@/components/map/useMapLibre";
import { Button, buttonVariants } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { conflictMessage } from "./ItineraryBoard";

type Stop = LatLng & { item: ItineraryItem; name: string };

const ROUTE_COLOR = "#001850";

/** 그날 일정 중 지도에 찍을 수 있는 것(좌표가 있는 장소)만, 순서대로 */
function stopsOf(items: ItineraryItem[], day: string): { stops: Stop[]; missing: number } {
  const dayItems = items.filter((i) => i.dayDate === day).sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  const stops = dayItems.flatMap((item) =>
    item.place?.lat != null && item.place?.lng != null ? [{ item, name: itemName(item), lat: item.place.lat, lng: item.place.lng }] : [],
  );
  return { stops, missing: dayItems.length - stops.length };
}

const pathLength = (path: LatLng[]) => path.slice(1).reduce((sum, p, i) => sum + distanceMeters(path[i], p), 0);

/**
 * 더 짧은 순서 찾기. 첫 장소(보통 숙소·첫 일정)는 그대로 두고 나머지 순서만 바꾼다.
 * 1) 가장 가까운 곳부터 차례로 고르고(nearest neighbor) 2) 구간 두 개를 맞바꿔 줄어들면 바꾸기를 반복한다(2-opt).
 * 하루 일정은 많아야 십여 곳이라 이 정도로 충분히 좋은 답이 바로 나온다.
 */
export function shorterOrder<T extends LatLng>(stops: T[]): T[] {
  if (stops.length < 3) return stops;
  const rest = stops.slice(1);
  const path = [stops[0]];
  while (rest.length > 0) {
    const last = path[path.length - 1];
    let best = 0;
    rest.forEach((p, i) => {
      if (distanceMeters(last, p) < distanceMeters(last, rest[best])) best = i;
    });
    path.push(rest.splice(best, 1)[0]);
  }
  let improved = true;
  while (improved) {
    improved = false;
    for (let i = 1; i < path.length - 1; i++) {
      for (let j = i + 1; j < path.length; j++) {
        const candidate = [...path.slice(0, i), ...path.slice(i, j + 1).reverse(), ...path.slice(j + 1)];
        if (pathLength(candidate) + 1 < pathLength(path)) {
          path.splice(0, path.length, ...candidate);
          improved = true;
        }
      }
    }
  }
  return path;
}

/** 오늘 날짜 "2027-01-10" (휴대폰 시간 기준) */
function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * 동선 지도: 하루 일정을 순서대로 번호 핀 + 선으로 잇고, 구간별 거리·도보 시간을 보여준다.
 * - 선은 장소 사이를 곧게 이은 것(실제 길은 아님). 실제 길과 대중교통은 "구글 지도로 길찾기"로 연다.
 * - 더 짧은 순서가 있으면 제안하고, 누르면 그 순서로 바꾼다.
 */
export function RouteView({ tripId, days, items, initialDay }: { tripId: number; days: string[]; items: ItineraryItem[]; initialDay?: string }) {
  const [day, setDay] = useState(() => {
    if (initialDay && days.includes(initialDay)) return initialDay;
    const today = localToday();
    if (days.includes(today)) return today;
    return days.find((d) => items.some((i) => i.dayDate === d && i.place?.lat != null)) ?? days[0];
  });
  const { stops, missing } = useMemo(() => stopsOf(items, day), [items, day]);

  return (
    <div className="mt-4">
      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1" role="tablist" aria-label="날짜 고르기">
        {days.map((d, i) => (
          <button
            key={d}
            type="button"
            role="tab"
            aria-selected={d === day}
            onClick={() => setDay(d)}
            className={cn(
              "shrink-0 rounded-full border px-3 py-1.5 text-sm",
              d === day ? "border-primary bg-accent font-semibold text-primary" : "border-border text-muted-foreground hover:bg-muted",
            )}
          >
            {i + 1}일차 <span className="text-xs">{formatDay(d)}</span>
          </button>
        ))}
      </div>

      <RouteMap stops={stops} />

      {missing > 0 ? (
        <p className="mt-1 text-xs text-muted-foreground">
          위치가 없는 일정 {missing}개는 지도에서 빠졌어요 (직접 적은 일정, 검색 없이 올린 장소).
        </p>
      ) : null}

      {stops.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
          이날은 지도에 찍을 장소가 없어요.
          <br />
          검색으로 올린 장소를 일정에 넣으면 동선이 그려져요.
        </p>
      ) : (
        <>
          <Legs stops={stops} />
          <RouteActions tripId={tripId} day={day} stops={stops} items={items} />
        </>
      )}
    </div>
  );
}

function RouteMap({ stops }: { stops: Stop[] }) {
  const container = useRef<HTMLDivElement>(null);
  const [start] = useState(() => (stops[0] ? { lat: stops[0].lat, lng: stops[0].lng } : undefined));
  const loaded = useMapLibre(container, { center: start, zoom: 13 });

  useEffect(() => {
    if (!loaded) return;
    const { lib, map } = loaded;
    // 선: 장소를 순서대로 이은 GeoJSON 선 하나. 처음이면 만들고, 그다음부터는 데이터만 바꾼다
    const line = {
      type: "Feature" as const,
      properties: {},
      geometry: { type: "LineString" as const, coordinates: stops.map((s) => [s.lng, s.lat]) },
    };
    const source = map.getSource("route") as import("maplibre-gl").GeoJSONSource | undefined;
    if (source) source.setData(line);
    else {
      map.addSource("route", { type: "geojson", data: line });
      map.addLayer({
        id: "route-line",
        type: "line",
        source: "route",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": ROUTE_COLOR, "line-width": 4, "line-opacity": 0.8, "line-dasharray": [1.5, 1.5] },
      });
    }

    const markers = stops.map((s, i) =>
      new lib.Marker({ element: pinElement({ label: String(i + 1), color: ROUTE_COLOR, size: 26, ariaLabel: `${i + 1}. ${s.name}` }) })
        .setLngLat([s.lng, s.lat])
        .setPopup(new lib.Popup({ offset: 16, closeButton: false }).setText(`${i + 1}. ${s.name}`))
        .addTo(map),
    );

    if (stops.length === 1) map.easeTo({ center: [stops[0].lng, stops[0].lat], zoom: 15 });
    else if (stops.length > 1) {
      const bounds = new lib.LngLatBounds();
      stops.forEach((s) => bounds.extend([s.lng, s.lat]));
      map.fitBounds(bounds, { padding: { top: 48, left: 48, right: 56, bottom: 72 }, maxZoom: 16 });
    }
    return () => markers.forEach((m) => m.remove());
  }, [loaded, stops]);

  return (
    <div className="relative mt-3">
      <div ref={container} className="h-80 w-full overflow-hidden rounded-lg border border-border" role="region" aria-label="동선 지도" />
      {!loaded ? (
        <div className="absolute inset-0 flex items-center justify-center">
          <Spinner />
        </div>
      ) : null}
    </div>
  );
}

/** 장소 목록과 그 사이 구간(거리·도보 시간) */
function Legs({ stops }: { stops: Stop[] }) {
  const total = pathLength(stops);
  return (
    <ol className="mt-4 flex flex-col" aria-label="동선">
      {stops.map((s, i) => {
        const next = stops[i + 1];
        const meters = next ? distanceMeters(s, next) : 0;
        const walk = next ? walkMinutes(meters) : null;
        return (
          <li key={s.item.id}>
            <div className="flex items-center gap-3">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: ROUTE_COLOR }}>
                {i + 1}
              </span>
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{s.name}</span>
              {s.item.startTime ? <span className="shrink-0 text-xs text-muted-foreground">{s.item.startTime}</span> : null}
            </div>
            {next ? (
              <p className="my-1 ml-3 flex items-center gap-1.5 border-l-2 border-dashed border-primary/40 py-1.5 pl-5 text-xs text-muted-foreground">
                {walk !== null ? <FootprintsIcon className="size-3.5" /> : <TrainFrontIcon className="size-3.5" />}
                {formatDistance(meters)} · {walk !== null ? `걸어서 약 ${walk}분` : "교통수단 추천"}
              </p>
            ) : null}
          </li>
        );
      })}
      {stops.length > 1 ? (
        <li className="mt-2 text-xs text-muted-foreground">직선으로 모두 {formatDistance(total)} · 실제 길은 조금 더 멀어요</li>
      ) : null}
    </ol>
  );
}

function RouteActions({ tripId, day, stops, items }: { tripId: number; day: string; stops: Stop[]; items: ItineraryItem[] }) {
  const move = useMoveItinerary(tripId);
  const [reordering, setReordering] = useState(false);
  const directions = googleDirectionsUrl(stops);
  const nextUp = stops.length > 0 ? googleDirectionsUrl([stops[0]], { fromHere: true }) : null;

  // 더 짧은 순서: 그날 모든 일정에 위치가 있을 때만 (위치 없는 일정이 끼면 어디에 둘지 알 수 없다)
  const dayCount = items.filter((i) => i.dayDate === day).length;
  const suggestion = useMemo(() => {
    if (stops.length < 3 || stops.length !== dayCount) return null;
    const better = shorterOrder(stops);
    const saved = pathLength(stops) - pathLength(better);
    // 너무 작은 차이(300m 미만 또는 15% 미만)는 굳이 권하지 않는다
    if (saved < 300 || saved / pathLength(stops) < 0.15) return null;
    return { order: better, saved };
  }, [stops, dayCount]);

  async function applyOrder(order: Stop[]) {
    setReordering(true);
    try {
      // 첫 장소는 그대로, 두 번째부터 "바로 앞 장소 다음"으로 하나씩 옮긴다. 매번 서버가 준 최신 목록(version)으로 다음을 옮긴다
      let current = items;
      for (let i = 1; i < order.length; i++) {
        const item = current.find((it) => it.id === order[i].item.id);
        if (!item) throw new Error("일정이 바뀌었어요");
        current = await move.moveAsync({ item, dayDate: day, afterItemId: order[i - 1].item.id });
      }
      toast.success(`더 짧은 순서로 바꿨어요 (${formatDistance(suggestion?.saved ?? 0)} 줄었어요)`);
    } catch (e) {
      toast.error(conflictMessage(e, "순서를 바꾸지 못했어요"));
    } finally {
      setReordering(false);
    }
  }

  const hasTimes = stops.some((s) => s.item.startTime);

  return (
    <div className="mt-4 flex flex-col gap-2">
      {suggestion ? (
        <section className="rounded-lg border border-primary/40 bg-accent/30 p-3" aria-label="더 짧은 순서 제안">
          <p className="text-sm font-semibold">이 순서로 가면 {formatDistance(suggestion.saved)} 덜 걸어요</p>
          <p className="mt-1 text-xs text-muted-foreground">{suggestion.order.map((s) => s.name).join(" → ")}</p>
          {hasTimes ? <p className="mt-1 text-xs text-muted-foreground">적어 둔 시간은 그대로라, 바꾼 뒤 시간을 한 번 확인해 주세요.</p> : null}
          <Button size="sm" variant="outline" className="mt-2 w-full" onClick={() => void applyOrder(suggestion.order)} disabled={reordering}>
            {reordering ? <Spinner /> : <ShuffleIcon />} 이 순서로 바꾸기
          </Button>
        </section>
      ) : null}
      {directions ? (
        <a href={directions} target="_blank" rel="noopener noreferrer" className={buttonVariants({ className: "w-full" })}>
          <NavigationIcon /> 구글 지도로 길찾기 (실제 길·대중교통)
        </a>
      ) : null}
      {nextUp ? (
        <a href={nextUp} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline", className: "w-full" })}>
          지금 위치에서 첫 장소까지
        </a>
      ) : null}
    </div>
  );
}
