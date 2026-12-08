import {
  CameraIcon,
  CoffeeIcon,
  MapPinIcon,
  ShoppingBagIcon,
  TicketIcon,
  UtensilsIcon,
  type LucideIcon,
} from "lucide-react";
import type { Place, PlaceCategory } from "@/lib/api";

/** 서버의 PLACE_CATEGORIES와 같은 목록. 화면에 보일 이름과 아이콘을 붙였다. */
/** emoji: 사진도 고른 이모지도 없을 때 보여줄 분류 기본 이모지 */
export const placeCategories: { value: PlaceCategory; label: string; icon: LucideIcon; emoji: string }[] = [
  { value: "food", label: "맛집", icon: UtensilsIcon, emoji: "🍽️" },
  { value: "cafe", label: "카페", icon: CoffeeIcon, emoji: "☕" },
  { value: "sight", label: "관광", icon: CameraIcon, emoji: "📸" },
  { value: "shopping", label: "쇼핑", icon: ShoppingBagIcon, emoji: "🛍️" },
  { value: "activity", label: "체험", icon: TicketIcon, emoji: "🎡" },
  { value: "etc", label: "기타", icon: MapPinIcon, emoji: "📍" },
];

/** 후보에 고를 수 있는 이모지 (여행지에서 자주 가는 곳 위주) */
export const placeEmojis = [
  "🍜", "🍣", "🍱", "🍙", "🍖", "🍢", "🍺", "🍰",
  "☕", "🧋", "🍦", "🥐", "🏯", "⛩️", "🗼", "🏰",
  "🌸", "🌊", "⛰️", "♨️", "🎡", "🎢", "🛍️", "🏨",
] as const;

/** 사진이 없을 때 보여줄 이모지: 고른 것 → 분류 기본값 */
export function placeEmojiOf(place: { emoji?: string | null; category?: PlaceCategory | null }): string {
  return place.emoji || categoryOf(place.category ?? null).emoji;
}

export function categoryOf(value: PlaceCategory | null) {
  return placeCategories.find((c) => c.value === value) ?? placeCategories[placeCategories.length - 1];
}

/** 후보는 표가 많은 순, 같으면 먼저 올린 순 */
export function sortCandidates(places: Place[]): Place[] {
  return [...places].sort((a, b) => b.voteCount - a.voteCount || a.createdAt.localeCompare(b.createdAt));
}
