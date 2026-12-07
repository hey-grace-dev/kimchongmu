import type { GeoPlace, Place, PlaceCategory } from "@/lib/api";
import { distanceMeters, type LatLng } from "@/components/map/useMapLibre";

/** 지도에서 찾은 장소 하나 (Google 검색 결과, 또는 검색이 꺼져 있을 때 지도에서 누른 가게) */
export type Found = {
  key: string;
  placeId: string | null;
  name: string;
  address: string | null;
  lat: number;
  lng: number;
  category: PlaceCategory;
  mapUrl: string | null;
};

/** 검색 결과 → Found (좌표가 없으면 지도에 못 찍으니 뺀다) */
export const fromGeo = (p: GeoPlace): Found | null =>
  p.lat == null || p.lng == null
    ? null
    : { key: p.placeId, placeId: p.placeId, name: p.name, address: p.address, lat: p.lat, lng: p.lng, category: p.category, mapUrl: p.mapUrl };

/** 이미 올린 장소 → Found (지도의 남색 점을 눌렀을 때) */
export const fromSaved = (p: Place & LatLng): Found => ({
  key: `saved:${p.id}`,
  placeId: p.googlePlaceId,
  name: p.name,
  address: p.address,
  lat: p.lat,
  lng: p.lng,
  category: p.category ?? "etc",
  mapUrl: p.mapUrl,
});

/** 이미 올린 같은 장소: 제외되지 않았고, 이름이 같거나 25m 안에 있으면 같은 곳으로 본다 */
export function findSamePlace(places: Place[] | undefined, f: Found): Place | undefined {
  return (places ?? []).find(
    (p) => p.status !== "dropped" && (p.name === f.name || (p.lat != null && p.lng != null && distanceMeters(p as LatLng, f) < 25)),
  );
}
