import { itemName, itemPoint, itemsOfDay, type ItineraryItem } from "@/lib/api";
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
  const stops = dayItems.flatMap((item, i) => {
    const point = itemPoint(item);
    return point ? [{ item, name: itemName(item), ...point, n: i + 1 }] : [];
  });
  return { stops, missing: dayItems.length - stops.length };
}

/** 장소를 순서대로 이었을 때 총 거리(m) */
export const pathLength = (path: LatLng[]) => path.slice(1).reduce((sum, p, i) => sum + distanceMeters(path[i], p), 0);

/**
 * 최소 거리 순서 찾기. 처음(보통 숙소·첫 일정)과 끝(마지막 일정)은 그대로 두고 사이 순서만 바꾼다.
 * - 사이가 7곳 이하면 모든 순서를 다 따져 정확히 가장 짧은 것을 고른다 (7! = 5040가지라 금방이다)
 * - 더 많으면 가장 가까운 곳부터 고르고(nearest neighbor) 구간 뒤집기(2-opt)로 다듬는다
 */
export function shorterOrder<T extends LatLng>(stops: T[]): T[] {
  if (stops.length < 4) return stops;
  const first = stops[0];
  const last = stops[stops.length - 1];
  const middle = stops.slice(1, -1);
  const total = (mid: T[]) => pathLength([first, ...mid, last]);

  if (middle.length <= 7) {
    let best = middle;
    let bestLength = total(middle);
    const permute = (rest: T[], picked: T[]) => {
      if (rest.length === 0) {
        const length = total(picked);
        if (length + 0.5 < bestLength) {
          best = picked;
          bestLength = length;
        }
        return;
      }
      rest.forEach((p, i) => permute([...rest.slice(0, i), ...rest.slice(i + 1)], [...picked, p]));
    };
    permute(middle, []);
    return [first, ...best, last];
  }

  const rest = [...middle];
  const path = [first];
  while (rest.length > 0) {
    const tail = path[path.length - 1];
    let best = 0;
    rest.forEach((p, i) => {
      if (distanceMeters(tail, p) < distanceMeters(tail, rest[best])) best = i;
    });
    path.push(rest.splice(best, 1)[0]);
  }
  path.push(last);
  let improved = true;
  while (improved) {
    improved = false;
    // 처음(0)과 끝(length-1)은 건드리지 않는다
    for (let i = 1; i < path.length - 2; i++) {
      for (let j = i + 1; j < path.length - 1; j++) {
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
