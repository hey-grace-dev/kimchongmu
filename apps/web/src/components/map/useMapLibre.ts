"use client";

import { useEffect, useState, type RefObject } from "react";
import "maplibre-gl/dist/maplibre-gl.css";

export type MapLib = typeof import("maplibre-gl");
export type LoadedMap = { lib: MapLib; map: import("maplibre-gl").Map };
export type LatLng = { lat: number; lng: number };

/** 지도 그림(타일): OpenFreeMap. 키·사용량 제한 없는 무료 지도(OpenStreetMap 데이터), 전 세계 */
const STYLE = "https://tiles.openfreemap.org/styles/liberty";

/**
 * 지도 하나를 만들어 돌려준다. 다 그려질 준비(load)가 끝나야 값이 생긴다(그 전에는 null).
 * - MapLibre는 무거워서(수백 KB) 지도가 필요한 화면에서만 불러온다(dynamic import).
 * - 지도는 처음 한 번만 만든다. 핀·선은 쓰는 쪽이 map을 받아 따로 그린다 (핀이 바뀔 때마다 지도를 새로 만들지 않게).
 */
export function useMapLibre(container: RefObject<HTMLDivElement | null>, start: { center?: LatLng; zoom?: number }): LoadedMap | null {
  const [loaded, setLoaded] = useState<LoadedMap | null>(null);

  useEffect(() => {
    let disposed = false;
    let map: import("maplibre-gl").Map | undefined;

    void import("maplibre-gl").then((lib) => {
      if (disposed || !container.current) return;
      // MapLibre 6은 지도 그림 계산을 별도 워커 파일에서 한다. 번들러가 그 파일 위치를 모르니 직접 알려준다
      lib.setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);
      map = new lib.Map({
        container: container.current,
        style: STYLE,
        center: start.center ? [start.center.lng, start.center.lat] : [127.0, 37.5],
        zoom: start.zoom ?? (start.center ? 13 : 2),
        attributionControl: { compact: true },
      });
      map.addControl(new lib.NavigationControl({ showCompass: false }), "top-right");
      // 내 위치 버튼: 여행 중에 "지금 여기서 가까운 곳"을 보려고. 누를 때만 위치 권한을 묻는다
      map.addControl(new lib.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, showAccuracyCircle: false }), "top-right");
      const ready = map;
      ready.on("load", () => {
        if (disposed) return;
        preferKoreanLabels(ready);
        // 출처 표시는 접어 둔 "i" 버튼으로 (MapLibre는 처음에 글자를 펼쳐 보여 지도 아래를 가린다. 누르면 펼쳐진다)
        const collapse = () => ready.getContainer().querySelector(".maplibregl-compact-show")?.classList.remove("maplibregl-compact-show");
        collapse();
        ready.once("idle", collapse);
        setLoaded({ lib, map: ready });
      });
    });

    return () => {
      disposed = true;
      map?.remove();
    };
    // 처음 위치는 처음 한 번만 쓴다 (그 뒤로는 사용자가 움직인 위치를 지킨다)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [container]);

  return loaded;
}

/**
 * 지도 글자를 한국어 이름이 있으면 한국어로, 없으면 현지 이름으로.
 * (OpenStreetMap에는 큰 도시·명소의 한국어 이름이 들어 있다. 작은 가게는 현지 이름 그대로라 간판과 맞춰 보기 좋다)
 */
function preferKoreanLabels(map: import("maplibre-gl").Map) {
  for (const layer of map.getStyle().layers ?? []) {
    if (layer.type !== "symbol") continue;
    const field = map.getLayoutProperty(layer.id, "text-field");
    // 도로 번호(ref)처럼 이름이 아닌 글자는 그대로 둔다
    if (!field || !JSON.stringify(field).includes("name")) continue;
    map.setLayoutProperty(layer.id, "text-field", ["coalesce", ["get", "name:ko"], ["get", "name"]]);
  }
}

/** 지도에 찍는 동그란 핀. label이 있으면 가운데 번호(1, 2, 3 …) */
export function pinElement({
  label,
  color,
  size = 18,
  ariaLabel,
}: {
  label?: string;
  color: string;
  size?: number;
  ariaLabel: string;
}): HTMLButtonElement {
  const el = document.createElement("button");
  el.type = "button";
  el.setAttribute("aria-label", ariaLabel);
  el.textContent = label ?? "";
  el.style.cssText =
    `width:${size}px;height:${size}px;border-radius:9999px;border:2px solid white;background:${color};` +
    "box-shadow:0 1px 4px rgba(0,0,0,.35);cursor:pointer;color:white;font:700 12px/1 system-ui,sans-serif;" +
    "display:flex;align-items:center;justify-content:center;padding:0";
  return el;
}

/** 두 지점 사이의 직선 거리(m). 지구를 공으로 보고 계산한다(하버사인 공식) */
export function distanceMeters(a: LatLng, b: LatLng): number {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** 1234 → "1.2km", 350 → "350m" */
export function formatDistance(m: number): string {
  return m >= 1000 ? `${(m / 1000).toFixed(m >= 10_000 ? 0 : 1)}km` : `${Math.round(m / 10) * 10}m`;
}

/**
 * 걸어서 몇 분쯤인지 어림. 길은 직선보다 30%쯤 돌아가고, 사람은 시속 4.5km쯤 걷는다.
 * 2.5km가 넘으면 걷기보다 교통수단을 권한다(null).
 */
export function walkMinutes(m: number): number | null {
  if (m > 2500) return null;
  return Math.max(1, Math.round((m * 1.3) / 75));
}
