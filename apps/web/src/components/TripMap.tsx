"use client";

import { useEffect, useRef } from "react";
import "maplibre-gl/dist/maplibre-gl.css";

export type MapPin = {
  id: number | string;
  name: string;
  lat: number;
  lng: number;
  /** confirmed: 진한 민트, candidate: 연한 민트, recommended: 회색 */
  tone: "confirmed" | "candidate" | "recommended";
};

const COLORS = { confirmed: "#059669", candidate: "#34d399", recommended: "#94a3b8" };

/**
 * 여행 지도: 목적지 근처에 후보 장소를 핀으로 보여준다.
 * - 지도 그림(타일)은 OpenFreeMap: 키·사용량 제한 없는 무료 지도(OpenStreetMap 데이터), 전 세계.
 * - MapLibre는 무거워서(수백 KB) 지도를 펼칠 때만 불러온다(dynamic import).
 * - 핀이 있으면 모두 보이게 맞추고, 없으면 목적지를 가운데로.
 */
export function TripMap({ center, pins, onPinClick }: { center?: { lat: number; lng: number }; pins: MapPin[]; onPinClick?: (pin: MapPin) => void }) {
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let disposed = false;
    let map: import("maplibre-gl").Map | undefined;

    void import("maplibre-gl").then((maplibre) => {
      if (disposed || !container.current) return;
      // MapLibre 6은 지도 그림 계산을 별도 워커 파일에서 한다. 번들러가 그 파일 위치를 모르니 직접 알려준다
      maplibre.setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);
      const first = pins[0];
      map = new maplibre.Map({
        container: container.current,
        style: "https://tiles.openfreemap.org/styles/liberty",
        center: center ? [center.lng, center.lat] : first ? [first.lng, first.lat] : [127.0, 37.5],
        zoom: center || first ? 12 : 2,
        attributionControl: { compact: true },
      });
      map.addControl(new maplibre.NavigationControl({ showCompass: false }), "top-right");

      for (const pin of pins) {
        const el = document.createElement("button");
        el.type = "button";
        el.setAttribute("aria-label", pin.name);
        el.style.cssText = `width:18px;height:18px;border-radius:9999px;border:3px solid white;background:${COLORS[pin.tone]};box-shadow:0 1px 4px rgba(0,0,0,.35);cursor:pointer`;
        el.addEventListener("click", () => onPinClick?.(pin));
        new maplibre.Marker({ element: el })
          .setLngLat([pin.lng, pin.lat])
          .setPopup(new maplibre.Popup({ offset: 14, closeButton: false }).setText(pin.name))
          .addTo(map);
      }

      if (pins.length > 1) {
        const bounds = new maplibre.LngLatBounds();
        pins.forEach((p) => bounds.extend([p.lng, p.lat]));
        map.fitBounds(bounds, { padding: 40, maxZoom: 15, duration: 0 });
      }
    });

    return () => {
      disposed = true;
      map?.remove();
    };
    // 핀 목록이 바뀌면 지도를 새로 그린다 (후보가 수십 개 이하라 충분히 빠르다)
  }, [center, pins, onPinClick]);

  return <div ref={container} className="h-80 w-full overflow-hidden rounded-lg border border-border" role="region" aria-label="여행 지도" />;
}
