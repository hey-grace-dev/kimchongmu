"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { NavigationIcon, RouteIcon, Share2Icon, ShuffleIcon, XIcon } from "lucide-react";
import { toast } from "sonner";
import type { ItineraryItem } from "@/lib/api";
import { googleDirectionsUrl } from "@/lib/googleMaps";
import { shareOrCopy } from "@/lib/share";
import { formatDay } from "@/lib/format";
import { conflictMessage, useMoveItinerary } from "@/lib/itineraryQueries";
import { cn } from "@/lib/utils";
import { formatDistance, pinElement, useMapLibre } from "@/components/map/useMapLibre";
import { Button, buttonVariants } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { pathLength, shorterOrder, type Route, type Stop } from "./routePlan";
import { dayDirectionsUrl, itineraryText } from "@/lib/shareItinerary";
import { useCurrentTrip } from "../TripContext";

/**
 * 일정 지도 부품 (일정 화면 위쪽 지도, 전체화면 지도, 동선 아래 버튼)
 * - 선은 장소 사이를 곧게 이은 것(실제 길은 아님). 실제 길과 대중교통은 "구글 지도로 길찾기"로 연다.
 * - 더 짧은 순서가 있으면 제안하고, 누르면 그 순서로 바꾼다.
 */

/**
 * 지도 전체화면. 위에 날짜 칩, 가운데 지도, 아래에 구글 지도로 보내기.
 * - 하루를 고르면: 구글 지도로 경로 열기 / 경로 보내기 / 그날 일정 보내기
 * - 전체면: 여행 전체 일정 보내기 (날마다 장소 링크와 경로 링크가 들어간다)
 */
export function FullscreenMap({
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

/**
 * 일정 지도. routes의 장소를 번호 핀과 점선으로 잇는다.
 * - center: 찍을 장소가 없을 때 처음 보여줄 곳 (여행 목적지)
 * - bare: 일정 화면 위쪽에 꽉 차게 넣을 때 (테두리·둥근 모서리 없이, 높이는 className으로)
 * - padding: 지도 위에 겹쳐 놓은 것(제목 카드, 아래 시트)에 핀이 가리지 않게 둘 여백
 */
export function RouteMap({
  routes,
  className,
  center,
  bare,
  padding = { top: 48, left: 48, right: 56, bottom: 72 },
}: {
  routes: Route[];
  className?: string;
  center?: { lat: number; lng: number };
  bare?: boolean;
  padding?: { top: number; left: number; right: number; bottom: number };
}) {
  const container = useRef<HTMLDivElement>(null);
  const [start] = useState(() => {
    const first = routes.find((r) => r.stops.length > 0)?.stops[0];
    return first ? { lat: first.lat, lng: first.lng } : center;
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
      r.stops.map((s) => {
        // 목록 카드와 같은 번호 (위치 없는 일정의 번호는 지도에서 건너뛴다)
        const text = several ? `${r.label} ${s.n}. ${s.name}` : `${s.n}. ${s.name}`;
        return new lib.Marker({ element: pinElement({ label: String(s.n), color: r.color, size: 26, ariaLabel: text }) })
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
      map.fitBounds(bounds, { padding, maxZoom: 16 });
    }
    return () => markers.forEach((m) => m.remove());
    // padding은 화면마다 고정값이라 바뀔 때 다시 맞추지 않는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, routes]);

  return (
    <div className={cn("relative", !bare && "mt-3", className)}>
      <div
        ref={container}
        className={cn(
          "w-full overflow-hidden",
          // 화면 위 작은 지도: 아래쪽이 시트에 반쯤 가려 출처 줄이 어중간하게 잘리므로 숨긴다 (전체화면 지도에는 "i"로 남는다)
          bare ? "h-full [&_.maplibregl-ctrl-bottom-right]:hidden" : "h-80 rounded-lg border border-border [.h-full>&]:h-full")}
        role="region"
        aria-label="일정 지도"
      />
      {!loaded ? (
        <div className="absolute inset-0 flex items-center justify-center">
          <Spinner />
        </div>
      ) : null}
    </div>
  );
}

/** 동선 아래: 구글 지도 길찾기 */
export function RouteActions({ stops }: { stops: Stop[] }) {
  const directions = googleDirectionsUrl(stops);
  const nextUp = stops.length > 0 ? googleDirectionsUrl([stops[0]], { fromHere: true }) : null;

  return (
    <div className="mt-4 flex flex-col gap-2">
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

/**
 * 최단 거리 재배치: 날짜 제목 옆 버튼 → 서랍.
 * 처음(보통 숙소·첫 일정)과 끝(마지막 일정)은 그대로 두고 사이 순서만 가장 짧게 바꾼다.
 * 그날 모든 일정에 위치가 있어야 한다 (위치 없는 일정은 어디에 둘지 알 수 없다). 사이에 2곳 이상 있어야 바꿀 게 있다.
 */
export function ReorderButton({ tripId, day, dayLabel, stops, items }: { tripId: number; day: string; dayLabel: string; stops: Stop[]; items: ItineraryItem[] }) {
  const [open, setOpen] = useState(false);
  const dayCount = items.filter((i) => i.dayDate === day).length;
  if (dayCount < 2) return null;
  return (
    <>
      <Button size="sm" variant="outline" className="shrink-0 rounded-full" onClick={() => setOpen(true)}>
        <RouteIcon /> 최단 거리
      </Button>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <div className="mx-auto w-full max-w-md">
            <DrawerHeader className="px-5 pt-5 pb-4">
              <DrawerTitle>{dayLabel} 최단 거리로 재배치</DrawerTitle>
              <DrawerDescription className="break-keep">처음과 끝 일정은 그대로 두고, 사이 순서만 가장 짧게 바꿔요.</DrawerDescription>
            </DrawerHeader>
            <div className="px-5 pb-8">
              <ReorderPanel tripId={tripId} day={day} stops={stops} items={items} dayCount={dayCount} />
            </div>
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}

function ReorderPanel({ tripId, day, stops, items, dayCount }: { tripId: number; day: string; stops: Stop[]; items: ItineraryItem[]; dayCount: number }) {
  const move = useMoveItinerary(tripId);
  const [reordering, setReordering] = useState(false);
  const missing = dayCount - stops.length;
  const suggestion = useMemo(() => {
    if (stops.length < 4 || missing > 0) return null;
    const better = shorterOrder(stops);
    return { order: better, saved: Math.max(0, pathLength(stops) - pathLength(better)) };
  }, [stops, missing]);
  // 10m도 안 줄면 이미 가장 짧은 순서
  const alreadyShortest = suggestion !== null && suggestion.saved < 10;
  const hasTimes = stops.some((s) => s.item.startTime);

  async function applyOrder(order: Stop[], saved: number) {
    setReordering(true);
    try {
      // 첫 장소는 그대로, 두 번째부터 "바로 앞 장소 다음"으로 하나씩 옮긴다. 매번 서버가 준 최신 목록(version)으로 다음을 옮긴다
      let current = items;
      for (let i = 1; i < order.length; i++) {
        const item = current.find((it) => it.id === order[i].item.id);
        if (!item) throw new Error("일정이 바뀌었어요");
        current = await move.moveAsync({ item, dayDate: day, afterItemId: order[i - 1].item.id });
      }
      toast.success(`최단 거리로 바꿨어요 (${formatDistance(saved)} 줄었어요)`);
    } catch (e) {
      toast.error(conflictMessage(e, "순서를 바꾸지 못했어요"));
    } finally {
      setReordering(false);
    }
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-4" aria-label="최소 거리 재배치">
      {missing > 0 ? (
        <p className="text-sm text-muted-foreground break-keep">
          위치가 없는 일정이 {missing}개 있어요. 일정을 눌러 &ldquo;지도에서 주소 찾기&rdquo;로 위치를 넣으면 재배치할 수 있어요.
        </p>
      ) : dayCount < 4 ? (
        <p className="text-sm text-muted-foreground break-keep">
          처음과 끝을 빼고 사이에 2곳 이상 있어야 순서를 바꿀 수 있어요. 지금은 {dayCount}곳이에요.
        </p>
      ) : suggestion && !alreadyShortest ? (
        <>
          <p className="text-xs text-muted-foreground">지금 {formatDistance(pathLength(stops))} (직선)</p>
          <p className="mt-1 text-base font-bold text-point-strong">{formatDistance(suggestion.saved)} 줄어요</p>
          <p className="mt-2 text-sm break-keep">{suggestion.order.map((s) => s.name).join(" → ")}</p>
          {hasTimes ? <p className="mt-2 text-xs text-muted-foreground">적어 둔 시간은 그대로라, 바꾼 뒤 시간을 한 번 확인해 주세요.</p> : null}
          <Button className="mt-4 w-full" onClick={() => void applyOrder(suggestion.order, suggestion.saved)} disabled={reordering}>
            {reordering ? <Spinner /> : <ShuffleIcon />} 이 순서로 바꾸기
          </Button>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">지금이 처음·끝을 그대로 둔 가장 짧은 순서예요.</p>
      )}
    </section>
  );
}
