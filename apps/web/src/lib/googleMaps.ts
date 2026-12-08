import type { LatLng } from "@/components/map/useMapLibre";

/**
 * 구글 지도 링크 만들기 (Google Maps URLs, 키·요금 없음). 휴대폰에서 누르면 구글 지도 앱이 열린다.
 */

/** 장소 하나: 좌표로 열고, Google 장소 ID가 있으면 그 가게로 정확히 */
export function googlePlaceUrl(place: LatLng & { googlePlaceId?: string | null }): string {
  const params = new URLSearchParams({ api: "1", query: `${place.lat},${place.lng}` });
  if (place.googlePlaceId) params.set("query_place_id", place.googlePlaceId);
  return `https://www.google.com/maps/search/?${params.toString()}`;
}

/** 글자로 찾기 (주소나 이름만 있을 때) */
export function googleSearchUrl(query: string): string {
  return `https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query }).toString()}`;
}

/**
 * 길찾기: 실제 길(대중교통·도보·차)과 걸리는 시간을 보여준다.
 * https://developers.google.com/maps/documentation/urls/get-started#directions-action
 *
 * - 출발지를 비우면 지금 내 위치에서 출발한다.
 * - 들르는 곳(waypoints)은 최대 9곳까지 받는다(휴대폰 브라우저는 3곳까지만 보일 수 있다). 넘치면 앞에서부터 9곳.
 */
/** 지금 내 위치에서 한 곳까지 구글 지도 길찾기. 좌표가 있으면 좌표로, 없으면 이름·주소로 */
export function directionsFromHereUrl(to: { point?: LatLng | null; query?: string | null }): string | null {
  if (to.point) return googleDirectionsUrl([to.point], { fromHere: true });
  if (!to.query) return null;
  return `https://www.google.com/maps/dir/?${new URLSearchParams({ api: "1", destination: to.query }).toString()}`;
}

export function googleDirectionsUrl(stops: LatLng[], { fromHere = false } = {}): string | null {
  if (stops.length === 0 || (!fromHere && stops.length < 2)) return null;
  const at = (p: LatLng) => `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`;
  const params = new URLSearchParams({ api: "1" });
  const route = fromHere ? stops : stops.slice(1);
  if (!fromHere) params.set("origin", at(stops[0]));
  params.set("destination", at(route[route.length - 1]));
  const waypoints = route.slice(0, -1).slice(0, 9);
  if (waypoints.length > 0) params.set("waypoints", waypoints.map(at).join("|"));
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}
