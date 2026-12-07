import { itemName, itemsOfDay, type ItineraryItem } from "@/lib/api";
import { googleDirectionsUrl, googlePlaceUrl } from "@/lib/googleMaps";
import { formatDay } from "@/lib/format";

/** 그날 위치가 있는 장소들로 만든 구글 지도 길찾기 주소 (2곳 이상일 때) */
export function dayDirectionsUrl(items: ItineraryItem[], day: string): string | null {
  const stops = itemsOfDay(items, day).flatMap((i) =>
    i.place?.lat != null && i.place?.lng != null ? [{ lat: i.place.lat, lng: i.place.lng }] : [],
  );
  return googleDirectionsUrl(stops);
}

/**
 * 카톡 등으로 보낼 일정 글. 날마다 순서·시간·장소, 장소마다 구글 지도 링크, 그날 경로 링크.
 * 예)
 *   홍콩 여행 · 1일차 12월 3일 (목)
 *   1. 09:30 딤섬집 https://www.google.com/maps/search/?…
 *   2. 숙소
 *   경로 https://www.google.com/maps/dir/?…
 */
export function itineraryText(tripTitle: string, items: ItineraryItem[], days: { day: string; label: string }[]): string {
  const blocks = days.flatMap(({ day, label }) => {
    const list = itemsOfDay(items, day);
    if (list.length === 0) return [];
    const lines = list.map((i, n) => {
      const link = i.place?.lat != null && i.place?.lng != null ? ` ${googlePlaceUrl({ lat: i.place.lat, lng: i.place.lng, googlePlaceId: i.place.googlePlaceId })}` : "";
      return `${n + 1}. ${i.startTime ? `${i.startTime} ` : ""}${itemName(i)}${link}`;
    });
    const route = dayDirectionsUrl(items, day);
    return [[`${label} ${formatDay(day)}`, ...lines, ...(route ? [`경로 ${route}`] : [])].join("\n")];
  });
  return [`${tripTitle} 일정`, ...blocks].join("\n\n");
}
