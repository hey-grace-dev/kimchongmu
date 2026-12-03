import { toast } from "sonner";
import { itemName, type ItineraryItem } from "@/lib/api";
import { googleDirectionsUrl } from "@/lib/directions";
import { formatDay } from "@/lib/format";

/** 구글 지도에서 장소 하나를 여는 주소 (Google 장소 ID가 있으면 그 가게로 정확히) */
export function googlePlaceUrl(place: { lat: number; lng: number; googlePlaceId?: string | null }): string {
  const params = new URLSearchParams({ api: "1", query: `${place.lat},${place.lng}` });
  if (place.googlePlaceId) params.set("query_place_id", place.googlePlaceId);
  return `https://www.google.com/maps/search/?${params.toString()}`;
}

/** 그날 일정 (순서대로) */
const dayItems = (items: ItineraryItem[], day: string) =>
  items.filter((i) => i.dayDate === day).sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);

/** 그날 위치가 있는 장소들로 만든 구글 지도 길찾기 주소 (2곳 이상일 때) */
export function dayDirectionsUrl(items: ItineraryItem[], day: string): string | null {
  const stops = dayItems(items, day).flatMap((i) =>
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
    const list = dayItems(items, day);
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

/** 휴대폰은 공유 시트(카톡 등), 공유 시트가 없는 PC는 복사 */
export async function shareOrCopy({ title, text, url }: { title: string; text?: string; url?: string }) {
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url });
    } catch {
      // 사용자가 공유 시트를 닫아도 오류가 나므로 조용히 끝낸다
    }
    return;
  }
  try {
    await navigator.clipboard.writeText([text, url].filter(Boolean).join("\n"));
    toast.success("복사했어요", { description: "카톡방에 붙여넣어 주세요." });
  } catch {
    toast.error("복사하지 못했어요");
  }
}
