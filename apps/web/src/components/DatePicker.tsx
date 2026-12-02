"use client";

import { useState } from "react";
import { ko } from "react-day-picker/locale";
import { CalendarDaysIcon, XIcon } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { buttonVariants } from "@/components/ui/button";
import { CalendarPanel, calendarSizeClass } from "@/components/CalendarPanel";
import { toIsoDate } from "@/components/DateRangePicker";
import { formatDateRange } from "@/lib/format";
import { cn } from "@/lib/utils";

/** "2027-01-03" → 그 날짜의 Date(이 기기 시간대 자정). new Date("2027-01-03")은 UTC라 하루가 밀릴 수 있다 */
function fromIso(value: string): Date {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/**
 * 날짜 하나 고르기 (마감일 등). 여행 기간 고르기(DateRangePicker)와 같은 달력·모양.
 * 칸을 누르면 바로 아래에 달력이 펼쳐지고, 날짜를 누르면 접힌다.
 * value/onChange는 "2027-01-03" 문자열(없으면 null)로 주고받는다.
 *
 * 버튼(trigger)과 달력(panel)을 따로 돌려준다. 버튼은 좁은 칸(2열 배치의 한 칸)에 두고,
 * 달력은 그 아래 넓은 곳에 두어 좁은 칸에 끼어 잘리지 않게 하기 위해서다.
 */
export function useDatePicker(value: string | null, onChange: (value: string | null) => void) {
  const [open, setOpen] = useState(false);
  const selected = value ? fromIso(value) : undefined;

  const trigger = (props: { id?: string; placeholder?: string }) => (
    <button
      type="button"
      id={props.id}
      aria-expanded={open}
      onClick={() => setOpen((o) => !o)}
      className={cn(
        buttonVariants({ variant: "outline", size: "lg" }),
        "w-full justify-start px-3 font-normal",
        !value && "text-muted-foreground",
      )}
    >
      <CalendarDaysIcon className="text-muted-foreground" />
      <span className="flex-1 truncate text-left">{value ? formatDateRange(value, null) : (props.placeholder ?? "날짜 고르기")}</span>
    </button>
  );

  const panel = (
    <CalendarPanel open={open}>
      <Calendar
        mode="single"
        locale={ko}
        selected={selected}
        defaultMonth={selected}
        onSelect={(date) => {
          onChange(date ? toIsoDate(date) : null);
          setOpen(false);
        }}
        className={calendarSizeClass}
      />
      <div className="flex w-full justify-between px-1">
        {value ? (
          <button
            type="button"
            onClick={() => {
              onChange(null);
              setOpen(false);
            }}
            className="inline-flex items-center gap-1 px-1 py-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <XIcon className="size-3" /> 날짜 지우기
          </button>
        ) : (
          <span />
        )}
        <button type="button" onClick={() => setOpen(false)} className="px-1 py-1 text-xs font-semibold text-primary">
          닫기
        </button>
      </div>
    </CalendarPanel>
  );

  return { trigger, panel };
}
