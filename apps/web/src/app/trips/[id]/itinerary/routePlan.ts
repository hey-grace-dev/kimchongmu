import { itemName, itemsOfDay, type ItineraryItem } from "@/lib/api";
import { distanceMeters, type LatLng } from "@/components/map/useMapLibre";

/** 일정 지도의 계산 부분 (화면과 따로): 지도에 찍을 장소, 날짜별 색, 더 짧은 순서 */

/** n: 그날 목록에서 몇 번째인지 (1부터). 위치가 없는 일정도 번호를 차지해서, 지도 번호는 건너뛸 수 있다 */
export type Stop = LatLng & { item: ItineraryItem; name: string; n: number };

/** 날짜별 색. 1일차는 로고 남색, 2일차는 살구색, 그다음은 서로 잘 구분되는 진한 색. 흰 글씨가 잘 보이게 진하게 고른다 */
const DAY_COLORS = ["#001850", "#e8582a", "#0f8a7e", "#7c3aed", "#c2410c", "#be185d", "#0369a1", "#4d7c0f"];
export const dayColor = (index: number) => DAY_COLORS[index % DAY_COLORS.length];

/** "전체" 보기 */
export const ALL = "all";

export type Route = { color: string; stops: Stop[]; label: string };

/** 그날 일정 중 지도에 찍을 수 있는 것(좌표가 있는 장소)만, 순서대로 */
export function stopsOf(items: ItineraryItem[], day: string): { stops: Stop[]; missing: number } {
  const dayItems = itemsOfDay(items, day);
  const stops = dayItems.flatMap((item, i) =>
    item.place?.lat != null && item.place?.lng != null
      ? [{ item, name: itemName(item), lat: item.place.lat, lng: item.place.lng, n: i + 1 }]
      : [],
  );
  return { stops, missing: dayItems.length - stops.length };
}

/** 장소를 순서대로 이었을 때 총 거리(m) */
export const pathLength = (path: LatLng[]) => path.slice(1).reduce((sum, p, i) => sum + distanceMeters(path[i], p), 0);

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
