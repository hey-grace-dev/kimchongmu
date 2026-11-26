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
export const placeCategories: { value: PlaceCategory; label: string; icon: LucideIcon }[] = [
  { value: "food", label: "맛집", icon: UtensilsIcon },
  { value: "cafe", label: "카페", icon: CoffeeIcon },
  { value: "sight", label: "관광", icon: CameraIcon },
  { value: "shopping", label: "쇼핑", icon: ShoppingBagIcon },
  { value: "activity", label: "체험", icon: TicketIcon },
  { value: "etc", label: "기타", icon: MapPinIcon },
];

export function categoryOf(value: PlaceCategory | null) {
  return placeCategories.find((c) => c.value === value) ?? placeCategories[placeCategories.length - 1];
}

/** 후보는 표가 많은 순, 같으면 먼저 올린 순 */
export function sortCandidates(places: Place[]): Place[] {
  return [...places].sort((a, b) => b.voteCount - a.voteCount || a.createdAt.localeCompare(b.createdAt));
}
