"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { FootprintsIcon, Maximize2Icon, NavigationIcon, Share2Icon, ShuffleIcon, TrainFrontIcon, XIcon } from "lucide-react";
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
import { dayDirectionsUrl, itineraryText, shareOrCopy } from "@/lib/shareItinerary";
import { useCurrentTrip } from "../TripContext";

type Stop = LatLng & { item: ItineraryItem; name: string };

/** 날짜별 색. 1일차는 로고 남색, 2일차는 살구색, 그다음은 서로 잘 구분되는 진한 색. 흰 글씨가 잘 보이게 진하게 고른다 */
const DAY_COLORS = ["#001850", "#e8582a", "#0f8a7e", "#7c3aed", "#c2410c", "#be185d", "#0369a1", "#4d7c0f"];
const dayColor = (index: number) => DAY_COLORS[index % DAY_COLORS.length];

/** "전체" 보기 */
const ALL = "all";

type Route = { color: string; stops: Stop[]; label: string };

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
 * 일정 지도
 * - 전체: 여행 모든 날의 일정을 날짜별 색으로 한 지도에. 핀 번호는 그날 안의 순서. 날짜를 누르면 그날만 본다
 * - 하루: 그날 일정을 순서대로 번호 핀 + 선으로 잇고, 구간별 거리·도보 시간을 보여준다.
 * - 선은 장소 사이를 곧게 이은 것(실제 길은 아님). 실제 길과 대중교통은 "구글 지도로 길찾기"로 연다.
 * - 더 짧은 순서가 있으면 제안하고, 누르면 그 순서로 바꾼다.
 */
export function RouteView({ tripId, days, items, initialDay }: { tripId: number; days: string[]; items: ItineraryItem[]; initialDay?: string }) {
  // 처음: "동선"을 눌러 들어왔으면 그날, 여행 중이면 오늘, 아니면 전체
  const [day, setDay] = useState(() => {
    if (initialDay && days.includes(initialDay)) return initialDay;
    const today = localToday();
    if (days.includes(today)) return today;
    return ALL;
  });
  const routes = useMemo(
    () => days.map((d, i) => ({ day: d, index: i, color: dayColor(i), label: `${i + 1}일차`, ...stopsOf(items, d) })),
    [items, days],
  );
  const current = day === ALL ? null : routes.find((r) => r.day === day);
  // 지도가 렌더마다 다시 맞춰지지 않게, 고른 날이나 일정이 바뀔 때만 새로 만든다
  const shown = useMemo(() => (current ? [current] : routes.filter((r) => r.stops.length > 0)), [current, routes]);
  const missing = current ? current.missing : routes.reduce((sum, r) => sum + r.missing, 0);
  const [full, setFull] = useState(false);

  const chips = (
    <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1" role="tablist" aria-label="날짜 고르기">
      <DayChip selected={day === ALL} onClick={() => setDay(ALL)}>
        전체
      </DayChip>
      {routes.map((r) => (
        <DayChip key={r.day} selected={r.day === day} color={r.color} onClick={() => setDay(r.day)}>
          {r.label} <span className="text-xs">{formatDay(r.day)}</span>
        </DayChip>
      ))}
    </div>
  );

  return (
    <div className="mt-4">
      {chips}

      <div className="relative">
        <RouteMap routes={shown} />
        <button
          type="button"
          onClick={() => setFull(true)}
          aria-label="지도 전체화면으로 보기"
          className="absolute top-5 left-2 flex h-9 items-center gap-1.5 rounded-full bg-background/95 px-3 text-sm font-semibold shadow-md hover:bg-background"
        >
          <Maximize2Icon className="size-4" /> 전체화면
        </button>
      </div>
      <FullscreenMap open={full} onClose={() => setFull(false)} chips={chips} routes={shown} items={items} days={routes} day={current?.day ?? null} />

      {missing > 0 ? (
        <p className="mt-1 text-xs text-muted-foreground">
          위치가 없는 일정 {missing}개는 지도에서 빠졌어요 (직접 적은 일정, 검색 없이 올린 장소).
        </p>
      ) : null}

      {shown.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
          {current ? "이날은" : "아직"} 지도에 찍을 장소가 없어요.
          <br />
          검색으로 올린 장소를 일정에 넣으면 동선이 그려져요.
        </p>
      ) : current ? (
        <>
          <Legs stops={current.stops} color={current.color} />
          <RouteActions tripId={tripId} day={current.day} stops={current.stops} items={items} />
        </>
      ) : (
        <AllDays routes={shown} onPick={setDay} />
      )}
    </div>
  );
}

/**
 * 지도 전체화면. 위에 날짜 칩, 가운데 지도, 아래에 구글 지도로 보내기.
 * - 하루를 고르면: 구글 지도로 경로 열기 / 경로 보내기 / 그날 일정 보내기
 * - 전체면: 여행 전체 일정 보내기 (날마다 장소 링크와 경로 링크가 들어간다)
 */
function FullscreenMap({
  open,
  onClose,
  chips,
  routes,
  items,
  days,
  day,
}: {
  open: boolean;
  onClose: () => void;
  chips: ReactNode;
  routes: Route[];
  items: ItineraryItem[];
  days: (Route & { day: string })[];
  day: string | null;
}) {
  const trip = useCurrentTrip();
  const directions = day ? dayDirectionsUrl(items, day) : null;
  const picked = days.filter((d) => (day ? d.day === day : true));
  const label = day ? `${picked[0]?.label} ${formatDay(day)}` : "전체";

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Popup className="fixed inset-0 z-50 flex flex-col bg-background transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0">
          <div className="flex items-center justify-between gap-2 px-5 pt-[calc(0.75rem+env(safe-area-inset-top))]">
            <Dialog.Title className="text-lg font-bold">일정 지도 · {label}</Dialog.Title>
            <Dialog.Close aria-label="전체화면 닫기" className="flex size-10 items-center justify-center rounded-full hover:bg-muted">
              <XIcon className="size-6" />
            </Dialog.Close>
          </div>
          <div className="px-5 pt-2">{chips}</div>
          {/* 서랍을 열 때마다 지도를 새로 그린다 (화면 크기에 맞춰) */}
          {open ? <RouteMap routes={routes} className="mx-5 mt-2 h-full min-h-0 flex-1" /> : null}
          <div className="flex flex-col gap-2 px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            {directions ? (
              <div className="grid grid-cols-2 gap-2">
                <a href={directions} target="_blank" rel="noopener noreferrer" className={buttonVariants({ className: "w-full" })}>
                  <NavigationIcon /> 구글 지도로 경로
                </a>
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => void shareOrCopy({ title: `${trip.title} ${label} 경로`, text: `${trip.title} ${label} 경로`, url: directions })}
                >
                  <Share2Icon /> 경로 보내기
                </Button>
              </div>
            ) : day ? (
              <p className="text-center text-xs text-muted-foreground">위치가 있는 장소가 2곳 이상이면 구글 지도 경로를 만들 수 있어요.</p>
            ) : (
              <p className="text-center text-xs text-muted-foreground">날짜를 고르면 그날 경로를 구글 지도로 열거나 보낼 수 있어요.</p>
            )}
            <Button
              variant="outline"
              className="w-full"
              onClick={() =>
                void shareOrCopy({
                  title: `${trip.title} 일정`,
                  text: itineraryText(trip.title, items, picked.map((d) => ({ day: d.day, label: d.label }))),
                })
              }
            >
              <Share2Icon /> {day ? "이날 일정 보내기" : "전체 일정 보내기"} (구글 지도 링크 포함)
            </Button>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function DayChip({ selected, color, onClick, children }: { selected: boolean; color?: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      onClick={onClick}
      className={cn(
        "flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm",
        selected ? "border-primary bg-accent font-semibold text-primary" : "border-border text-muted-foreground hover:bg-muted",
      )}
    >
      {color ? <span className="size-2.5 rounded-full" style={{ background: color }} aria-hidden /> : null}
      {children}
    </button>
  );
}

/** 전체 보기 아래: 날짜별 장소를 색 점과 함께 한 줄씩. 날짜를 누르면 그날 동선으로 */
function AllDays({ routes, onPick }: { routes: (Route & { day: string })[]; onPick: (day: string) => void }) {
  return (
    <ul className="mt-4 flex flex-col gap-2" aria-label="날짜별 장소">
      {routes.map((r) => (
        <li key={r.day}>
          <button
            type="button"
            onClick={() => onPick(r.day)}
            className="flex w-full items-start gap-3 rounded-lg border border-border px-3 py-2.5 text-left hover:bg-muted"
          >
            <span className="mt-1 size-3 shrink-0 rounded-full" style={{ background: r.color }} aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="text-sm font-semibold">
                {r.label} <span className="font-normal text-muted-foreground">{formatDay(r.day)} · {r.stops.length}곳</span>
              </span>
              <span className="mt-0.5 block text-xs break-keep text-muted-foreground">
                {r.stops.map((s, i) => `${i + 1}. ${s.name}`).join("  ")}
              </span>
            </span>
            <span className="shrink-0 self-center text-xs text-primary">동선 보기</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function RouteMap({ routes, className }: { routes: Route[]; className?: string }) {
  const container = useRef<HTMLDivElement>(null);
  const [start] = useState(() => {
    const first = routes.find((r) => r.stops.length > 0)?.stops[0];
    return first ? { lat: first.lat, lng: first.lng } : undefined;
  });
  const loaded = useMapLibre(container, { center: start, zoom: 13 });

  useEffect(() => {
    if (!loaded) return;
    const { lib, map } = loaded;
    // 선: 날짜마다 장소를 순서대로 이은 선. 색은 각 선의 color 값으로. 처음이면 만들고, 그다음부터는 데이터만 바꾼다
    const lines = {
      type: "FeatureCollection" as const,
      features: routes.map((r) => ({
        type: "Feature" as const,
        properties: { color: r.color },
        geometry: { type: "LineString" as const, coordinates: r.stops.map((s) => [s.lng, s.lat]) },
      })),
    };
    const source = map.getSource("route") as import("maplibre-gl").GeoJSONSource | undefined;
    if (source) source.setData(lines);
    else {
      map.addSource("route", { type: "geojson", data: lines });
      map.addLayer({
        id: "route-line",
        type: "line",
        source: "route",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": ["get", "color"], "line-width": 4, "line-opacity": 0.8, "line-dasharray": [1.5, 1.5] },
      });
    }

    const several = routes.length > 1;
    const markers = routes.flatMap((r) =>
      r.stops.map((s, i) => {
        const text = several ? `${r.label} ${i + 1}. ${s.name}` : `${i + 1}. ${s.name}`;
        return new lib.Marker({ element: pinElement({ label: String(i + 1), color: r.color, size: 26, ariaLabel: text }) })
          .setLngLat([s.lng, s.lat])
          .setPopup(new lib.Popup({ offset: 16, closeButton: false }).setText(text))
          .addTo(map);
      }),
    );

    const all = routes.flatMap((r) => r.stops);
    if (all.length === 1) map.easeTo({ center: [all[0].lng, all[0].lat], zoom: 15 });
    else if (all.length > 1) {
      const bounds = new lib.LngLatBounds();
      all.forEach((s) => bounds.extend([s.lng, s.lat]));
      map.fitBounds(bounds, { padding: { top: 48, left: 48, right: 56, bottom: 72 }, maxZoom: 16 });
    }
    return () => markers.forEach((m) => m.remove());
  }, [loaded, routes]);

  return (
    <div className={cn("relative mt-3", className)}>
      <div ref={container} className="h-80 w-full overflow-hidden rounded-lg border border-border [.h-full>&]:h-full" role="region" aria-label="일정 지도" />
      {!loaded ? (
        <div className="absolute inset-0 flex items-center justify-center">
          <Spinner />
        </div>
      ) : null}
    </div>
  );
}

/** 장소 목록과 그 사이 구간(거리·도보 시간) */
function Legs({ stops, color }: { stops: Stop[]; color: string }) {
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
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: color }}>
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
