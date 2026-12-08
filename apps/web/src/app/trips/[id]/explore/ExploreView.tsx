"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeftIcon, RotateCwIcon, SearchIcon } from "lucide-react";
import { toast } from "sonner";
import { geoPlace, geoSearch, itemName, itemPoint, type Place } from "@/lib/api";
import { usePlaces, useAddPlace } from "@/lib/placeQueries";
import { daysBetween, formatDay } from "@/lib/format";
import { useAddItinerary, useItinerary, useLocateItinerary } from "@/lib/itineraryQueries";
import { cn } from "@/lib/utils";
import { distanceMeters, pinElement, useMapLibre, type LatLng } from "@/components/map/useMapLibre";
import { PlaceSearch, useGeoEnabled } from "@/components/PlaceSearch";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useCurrentTrip } from "../TripContext";
import { findSamePlace, fromGeo, fromSaved, type Found } from "./found";
import { PlaceInfoDrawer } from "./PlaceInfoDrawer";

/** 저장 요청이 너무 오래 걸리면(서버가 잠들어 깨는 중 등) 스피너를 멈추고 다시 누를 수 있게 한다 */
const SAVE_TIMEOUT_MS = 20_000;
function withTimeout<T>(promise: Promise<T>): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error("timeout")), SAVE_TIMEOUT_MS)),
  ]);
}

const RESULT_COLOR = "#e11d48"; // 검색 결과: 진한 분홍 (이미 올린 후보의 남색과 구분)
const SAVED_COLORS = { confirmed: "#001850", candidate: "#7b8fd8" };

const newSession = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()).slice(2));

/**
 * 지도에서 찾기
 * - 검색하면 지도 가운데 근처의 결과가 번호 핀으로 찍힌다. 핀이나 아래 목록을 누르면 카드가 뜨고, 바로 후보로 올린다.
 * - 지도에 보이는 가게·명소 이름을 눌러도 그곳을 찾아 준다.
 * - 지도를 옮기면 "이 지역에서 다시 검색"으로 그 동네에서 다시 찾는다.
 * - 이미 올린 후보는 남색 점으로 같이 보여서, 어디에 몰려 있는지 한눈에 본다.
 *
 * 위치 모드 (/itinerary/find?item=12): 직접 적은 일정("호텔 체크인")의 "지도에서 주소 찾기"로 들어온다.
 * - 주소·장소를 찾아 고르면 그 일정에 위치만 붙인다(장소는 새로 만들지 않는다). 동선 지도에 번호로 나온다.
 *
 * 일정 모드 (/itinerary/find?day=2027-01-10): 일정 탭의 "일정 추가 → 지도에서 장소 찾기"로 들어온다.
 * - 고른 곳을 후보가 아니라 그날 일정 맨 뒤에 바로 넣고(서버가 확정 장소로 함께 만든다), 일정 탭으로 돌아간다.
 * - 이미 확정된 같은 장소가 일정 밖에 있으면 그 장소를 넣는다. 투표 중인 후보는 총무가 확정해야 넣을 수 있다.
 */
export function ExploreView() {
  const trip = useCurrentTrip();
  const geoEnabled = useGeoEnabled();
  const { data: places } = usePlaces(trip.id);
  const add = useAddPlace(trip.id);
  const addToDay = useAddItinerary(trip.id);
  const { data: items } = useItinerary(trip.id);
  const router = useRouter();
  const params = useSearchParams();
  const dayParam = params.get("day");
  const itemParam = Number(params.get("item"));
  // 위치 모드: 직접 적은 일정일 때만
  const locItem = itemParam ? items?.find((i) => i.id === itemParam && i.place === null) : undefined;
  const locate = useLocateItinerary(trip.id);
  const days = trip.startDate && trip.endDate ? daysBetween(trip.startDate, trip.endDate) : [];
  // 일정 모드: 여행 기간 안의 날짜일 때만
  const day = !itemParam && dayParam && days.includes(dayParam) ? dayParam : null;
  const dayLabel = day ? `${days.indexOf(day) + 1}일차 ${formatDay(day)}` : null;

  const container = useRef<HTMLDivElement>(null);
  const [start] = useState<LatLng | undefined>(() => (trip.lat != null && trip.lng != null ? { lat: trip.lat, lng: trip.lng } : undefined));
  const loaded = useMapLibre(container, { center: start, zoom: start ? 14 : 2 });

  // 여행 목적지 좌표가 없으면(직접 적은 목적지) 이미 좌표가 있는 장소로 한 번 옮긴다.
  // 일정 모드면 그날 일정의 마지막 장소(다음 갈 곳은 보통 그 근처), 아니면 아무 장소나
  const recentered = useRef(false);
  useEffect(() => {
    if (start || recentered.current || !loaded || !places || !items) return;
    const nearDay = day ?? locItem?.dayDate;
    const dayStops = nearDay ? items.filter((i) => i.dayDate === nearDay).flatMap((i) => itemPoint(i) ?? []) : [];
    const near = locItem?.location ?? dayStops.at(-1) ?? places.find((p) => p.lat != null && p.lng != null);
    if (near?.lat == null || near.lng == null) return;
    recentered.current = true;
    loaded.map.jumpTo({ center: [near.lng, near.lat], zoom: 14 });
  }, [start, loaded, places, items, day, locItem]);

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Found[]>([]);
  const [selected, setSelected] = useState<Found | null>(null);
  // 고른 곳의 정보 서랍. 닫으면 핀 강조는 두고 서랍만 내린다 (같은 곳을 다시 누르면 다시 뜬다)
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  const choose = (f: Found) => {
    setDismissedKey(null);
    setSelected(f);
  };
  const [searching, setSearching] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [searchedNear, setSearchedNear] = useState<LatLng | null>(null);
  const [moved, setMoved] = useState(false);
  const [adding, setAdding] = useState(false);

  const center = (): LatLng | undefined => {
    if (!loaded) return start;
    const c = loaded.map.getCenter();
    return { lat: c.lat, lng: c.lng };
  };

  async function search(q: string) {
    const text = q.trim();
    if (text.length < 2) {
      setNotice("두 글자 이상 적어 주세요");
      return;
    }
    const near = center();
    setSearching(true);
    setNotice(null);
    try {
      const found = (await geoSearch(text, near)).map(fromGeo).filter((f): f is Found => f !== null);
      setResults(found);
      setSelected(null);
      setSearchedNear(near ?? null);
      setMoved(false);
      if (found.length === 0) setNotice("이 근처에서 찾지 못했어요. 다른 이름으로 찾아보거나 지도를 옮겨 보세요.");
      else if (loaded) {
        const bounds = new loaded.lib.LngLatBounds();
        found.forEach((f) => bounds.extend([f.lng, f.lat]));
        loaded.map.fitBounds(bounds, { padding: { top: 48, left: 48, right: 56, bottom: 72 }, maxZoom: 16 });
      }
    } catch {
      setNotice("검색하지 못했어요. 잠시 후 다시 해 주세요.");
    } finally {
      setSearching(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void search(query);
  }

  function pick(f: Found) {
    choose(f);
    loaded?.map.easeTo({ center: [f.lng, f.lat], zoom: Math.max(loaded.map.getZoom(), 15) });
  }

  // 지도에서 가게·명소 이름을 누르면: 검색이 켜져 있으면 그 이름으로 그 자리 근처를 찾아 가장 가까운 곳을, 꺼져 있으면 지도 정보 그대로
  const geoEnabledRef = useRef(geoEnabled);
  // 위치 모드에서는 이름 없는 빈 자리를 눌러도 그 자리를 고른다 (주소 검색이 안 될 때, 검색에 안 나오는 곳)
  const locateModeRef = useRef(!!itemParam);
  useEffect(() => {
    geoEnabledRef.current = geoEnabled;
    locateModeRef.current = !!itemParam;
  }, [geoEnabled, itemParam]);

  useEffect(() => {
    if (!loaded) return;
    const { map } = loaded;
    const onClick = async (e: import("maplibre-gl").MapMouseEvent) => {
      const feature = map.queryRenderedFeatures(e.point).find((f) => f.sourceLayer === "poi" && f.properties?.name);
      if (!feature) {
        if (locateModeRef.current) {
          const { lat, lng } = e.lngLat;
          choose({ key: `pin:${lat.toFixed(5)},${lng.toFixed(5)}`, placeId: null, name: "지도에서 고른 위치", address: null, lat, lng, category: "etc", mapUrl: null });
        }
        return;
      }
      const name = String(feature.properties["name:ko"] ?? feature.properties.name);
      const at: LatLng =
        feature.geometry.type === "Point"
          ? { lng: feature.geometry.coordinates[0], lat: feature.geometry.coordinates[1] }
          : { lat: e.lngLat.lat, lng: e.lngLat.lng };
      const fallback: Found = { key: `osm:${feature.id ?? name}`, placeId: null, name, address: null, ...at, category: "etc", mapUrl: null };

      if (!geoEnabledRef.current) {
        choose(fallback);
        return;
      }
      setSearching(true);
      try {
        const found = (await geoSearch(name, at)).map(fromGeo).filter((f): f is Found => f !== null);
        const nearest = found.sort((a, b) => distanceMeters(a, at) - distanceMeters(b, at))[0];
        const hit = nearest && distanceMeters(nearest, at) < 300 ? nearest : fallback;
        setResults((list) => (list.some((r) => r.key === hit.key) ? list : [hit, ...list]));
        choose(hit);
      } catch {
        choose(fallback);
      } finally {
        setSearching(false);
      }
    };
    // 이름 위에 올리면 손가락 모양 (누를 수 있다는 표시)
    const onMove = (e: import("maplibre-gl").MapMouseEvent) => {
      const hit = map.queryRenderedFeatures(e.point).some((f) => f.sourceLayer === "poi" && f.properties?.name);
      map.getCanvas().style.cursor = hit ? "pointer" : "";
    };
    map.on("click", onClick);
    map.on("mousemove", onMove);
    return () => {
      map.off("click", onClick);
      map.off("mousemove", onMove);
    };
  }, [loaded]);

  // 검색한 뒤 지도를 500m 넘게 옮기면 "이 지역에서 다시 검색"을 보여준다
  useEffect(() => {
    if (!loaded || !searchedNear) return;
    const { map } = loaded;
    const onMoveEnd = () => {
      const c = map.getCenter();
      setMoved(distanceMeters(searchedNear, { lat: c.lat, lng: c.lng }) > 500);
    };
    map.on("moveend", onMoveEnd);
    return () => {
      map.off("moveend", onMoveEnd);
    };
  }, [loaded, searchedNear]);

  // 핀: 이미 올린 후보(남색 점) + 검색 결과(번호 핀). 고른 곳은 크게
  const savedPins = useMemo(
    () => (places ?? []).filter((p): p is Place & LatLng => p.status !== "dropped" && p.lat != null && p.lng != null),
    [places],
  );
  useEffect(() => {
    if (!loaded) return;
    const { lib, map } = loaded;
    const markers: import("maplibre-gl").Marker[] = [];
    for (const p of savedPins) {
      const el = pinElement({ color: SAVED_COLORS[p.status === "confirmed" ? "confirmed" : "candidate"], size: 18, ariaLabel: `이미 올린 후보: ${p.name}` });
      // 누르면 검색 결과처럼 정보 서랍이 뜬다 (확정·투표 중 표시, 사진, 구글 지도)
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        pick(fromSaved(p));
      });
      markers.push(new lib.Marker({ element: el }).setLngLat([p.lng, p.lat]).addTo(map));
    }
    results.forEach((f, i) => {
      const isSelected = selected?.key === f.key;
      const el = pinElement({ label: String(i + 1), color: RESULT_COLOR, size: isSelected ? 30 : 22, ariaLabel: `${i + 1}. ${f.name}` });
      if (isSelected) el.style.zIndex = "2";
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        pick(f);
      });
      markers.push(new lib.Marker({ element: el }).setLngLat([f.lng, f.lat]).addTo(map));
    });
    // 검색 결과에 없는 곳(지도에서 누른 곳)을 골랐으면 그 자리에도 핀
    if (selected && !results.some((r) => r.key === selected.key)) {
      markers.push(new lib.Marker({ element: pinElement({ color: RESULT_COLOR, size: 30, ariaLabel: selected.name }) }).setLngLat([selected.lng, selected.lat]).addTo(map));
    }
    return () => markers.forEach((m) => m.remove());
    // pick은 매번 새로 만들어지지만 하는 일은 같다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, savedPins, results, selected]);

  /** 고른 곳이 이미 올린 장소인지 (같은 이름이거나 25m 안) */
  const existing = selected ? findSamePlace(places, selected) : undefined;
  const existingScheduled = existing ? (items ?? []).some((i) => i.place?.id === existing.id) : false;

  async function addSelectedToDay() {
    if (!selected || !day) return;
    setAdding(true);
    try {
      if (existing) {
        await addToDay.mutateAsync({ placeId: existing.id, dayDate: day });
      } else {
        await addToDay.mutateAsync({
          dayDate: day,
          place: {
            name: selected.name,
            address: selected.address ?? undefined,
            category: selected.category,
            lat: selected.lat,
            lng: selected.lng,
            googlePlaceId: selected.placeId ?? undefined,
          },
        });
      }
      toast.success(`${selected.name} · ${formatDay(day)} 일정에 넣었어요`);
      router.push(`/trips/${trip.id}/itinerary`);
    } catch {
      toast.error("일정에 넣지 못했어요");
      setAdding(false);
    }
  }

  async function locateSelected() {
    if (!selected || !locItem) return;
    setAdding(true);
    try {
      await withTimeout(
        locate.mutateAsync({
          item: locItem,
          location: { lat: selected.lat, lng: selected.lng, address: selected.address ? `${selected.name} · ${selected.address}` : selected.name },
        }),
      );
      toast.success(`"${itemName(locItem)}" 위치를 정했어요`);
      router.push(`/trips/${trip.id}/itinerary`);
    } catch (e) {
      toast.error(e instanceof Error && e.message === "timeout" ? "응답이 늦어요. 잠시 후 다시 눌러 주세요" : "위치를 정하지 못했어요");
      setAdding(false);
    }
  }

  async function addSelected() {
    if (!selected) return;
    if (locItem) return locateSelected();
    // 위치 모드인데 일정을 아직 못 받았으면(또는 지워진 일정) 후보로 잘못 올리지 않는다
    if (itemParam) {
      toast.error(items === undefined ? "일정을 불러오는 중이에요. 잠시 후 다시 눌러 주세요" : "위치를 정할 일정을 찾지 못했어요");
      return;
    }
    if (day) return addSelectedToDay();
    setAdding(true);
    try {
      // 현지어 주소(택시 기사용)·정확한 분류는 상세 조회에만 있다. 실패해도 검색 결과만으로 올린다
      const detail = selected.placeId && geoEnabled ? await geoPlace(selected.placeId, newSession()).catch(() => null) : null;
      const place = await add.mutateAsync({
        name: selected.name,
        address: (detail?.address ?? selected.address) || undefined,
        localAddress: detail?.localAddress ?? undefined,
        mapUrl: (detail?.mapUrl ?? selected.mapUrl) || undefined,
        category: detail?.category ?? selected.category,
        lat: selected.lat,
        lng: selected.lng,
        googlePlaceId: selected.placeId ?? undefined,
      });
      toast.success(`"${place.name}"을(를) 후보로 올렸어요`);
    } catch {
      toast.error("후보를 올리지 못했어요");
    } finally {
      setAdding(false);
    }
  }

  return (
    <>
      <Link
        href={`/trips/${trip.id}${day || itemParam ? "/itinerary" : ""}`}
        className="inline-flex items-center gap-1 text-sm text-muted-foreground"
      >
        <ArrowLeftIcon className="size-4" /> {day || itemParam ? "일정" : trip.title}
      </Link>
      <h1 className="mt-2 text-2xl font-bold break-keep">
        {locItem ? `"${itemName(locItem)}" 위치 찾기` : dayLabel ? `${dayLabel}에 넣을 곳` : "지도에서 찾기"}
      </h1>

      {geoEnabled ? (
        <form onSubmit={onSubmit} className="mt-4 flex gap-2" role="search">
          {/* 적는 동안 아래에 추천 목록(자동완성). 고르면 그곳으로, 엔터·검색 버튼은 근처 결과를 모두 지도에 */}
          <div className="min-w-0 flex-1">
            <PlaceSearch
              kind="place"
              ariaLabel="장소 검색"
              bias={start}
              placeholder={itemParam ? "주소나 장소 이름 (예: 호텔 이름)" : "딤섬, 야경, 카페 … 이름이나 종류"}
              onTextChange={setQuery}
              onPick={(place) => {
                const f = fromGeo(place);
                if (!f) return;
                setResults((list) => [f, ...list.filter((r) => r.key !== f.key)]);
                pick(f);
              }}
            />
          </div>
          <Button type="submit" disabled={searching} aria-label="검색">
            {searching ? <Spinner /> : <SearchIcon />}
          </Button>
        </form>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground break-keep">
          {itemParam
            ? "주소 검색이 꺼져 있어요. 지도의 원하는 자리나 가게·명소 이름을 눌러 위치를 정해요."
            : "장소 검색이 꺼져 있어요. 지도에 보이는 가게·명소 이름을 눌러 고를 수 있어요."}
        </p>
      )}

      <div className="relative mt-3">
        <div ref={container} className="h-[65dvh] min-h-80 w-full overflow-hidden rounded-lg border border-border" role="region" aria-label="장소 찾는 지도" />
        {moved && geoEnabled && query.trim().length >= 2 ? (
          <Button
            size="sm"
            variant="outline"
            className="absolute top-3 left-1/2 -translate-x-1/2 bg-background shadow-md"
            onClick={() => void search(query)}
            disabled={searching}
          >
            <RotateCwIcon /> 이 지역에서 다시 검색
          </Button>
        ) : null}
        {!loaded ? <div className="absolute inset-0 flex items-center justify-center"><Spinner /></div> : null}
      </div>
      <p className="mt-1 text-xs text-muted-foreground break-keep">
        {itemParam
          ? "검색하거나, 지도의 원하는 자리를 눌러 위치를 정해요."
          : "지도의 가게·명소 이름을 눌러도 찾아줘요. 남색 점은 이미 올린 후보예요."}
      </p>
      {notice ? <p className="mt-2 text-sm text-muted-foreground" role="status">{notice}</p> : null}

      <PlaceInfoDrawer
        place={selected}
        open={selected !== null && selected.key !== dismissedKey}
        onClose={() => selected && setDismissedKey(selected.key)}
        existing={existing}
        scheduled={existingScheduled}
        mode={itemParam ? "locate" : day !== null ? "day" : "candidate"}
        adding={adding}
        onAdd={() => void addSelected()}
      />

      {results.length > 0 ? (
        <ol className="mt-3 flex flex-col gap-1.5" aria-label="검색 결과">
          {results.map((f, i) => (
            <li key={f.key}>
              <button
                type="button"
                onClick={() => pick(f)}
                aria-current={selected?.key === f.key}
                className={cn(
                  "flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left",
                  selected?.key === f.key ? "border-primary bg-accent/40" : "border-border hover:bg-muted",
                )}
              >
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: RESULT_COLOR }}>
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{f.name}</span>
                  {f.address ? <span className="block truncate text-xs text-muted-foreground">{f.address}</span> : null}
                </span>
                {findSamePlace(places, f) ? <span className="shrink-0 text-xs text-primary">올림</span> : null}
              </button>
            </li>
          ))}
        </ol>
      ) : null}
    </>
  );
}
