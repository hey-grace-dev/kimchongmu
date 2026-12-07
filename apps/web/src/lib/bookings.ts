import { BedDoubleIcon, ClipboardListIcon, PlaneIcon, TicketIcon, type LucideIcon } from "lucide-react";
import type { BookingType } from "@/lib/api";
import { daysUntil, todayIso } from "@/lib/format";

/** 서버 BOOKING_TYPES와 같은 목록. 화면에 보일 이름과 아이콘을 붙였다 */
export const bookingTypes: { value: BookingType; label: string; icon: LucideIcon }[] = [
  { value: "flight", label: "항공", icon: PlaneIcon },
  { value: "stay", label: "숙소", icon: BedDoubleIcon },
  { value: "ticket", label: "티켓", icon: TicketIcon },
  { value: "etc", label: "할 일", icon: ClipboardListIcon },
];

export function bookingTypeOf(value: BookingType) {
  return bookingTypes.find((t) => t.value === value) ?? bookingTypes[bookingTypes.length - 1];
}

/**
 * 마감일 표시: "D-3", "오늘 마감", "2일 지남"
 * tone: 지났으면 danger, 3일 이내면 warning, 그 밖은 muted
 */
export function dueLabel(dueDate: string, today = todayIso()): { text: string; tone: "danger" | "warning" | "muted" } {
  const left = daysUntil(today, dueDate);
  if (left < 0) return { text: `${-left}일 지남`, tone: "danger" };
  if (left === 0) return { text: "오늘 마감", tone: "warning" };
  return { text: `D-${left}`, tone: left <= 3 ? "warning" : "muted" };
}
