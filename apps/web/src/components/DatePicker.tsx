"use client";

import { useState } from "react";
import { ko } from "react-day-picker/locale";
import { CalendarDaysIcon, XIcon } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { buttonVariants } from "@/components/ui/button";
import { formatDateRange } from "@/lib/format";
import { cn } from "@/lib/utils";
import { toIsoDate } from "@/components/DateRangePicker";

/** "2027-01-03" → 그 날짜의 Date(이 기기 시간대 자정). new Date("2027-01-03")은 UTC라 하루가 밀릴 수 있다 */
function fromIso(value: string): Date {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/**
 * 날짜 하나 고르기 (마감일 등). 여행 기간 고르기(DateRangePicker)와 같은 달력·모양.
 * value/onChange는 "2027-01-03" 문자열(없으면 null)로 주고받는다.
 */
export function DatePicker({
  id,
  value,
  onChange,
  placeholder = "날짜 고르기",
}: {
  id?: string;
  value: string | null;
  onChange: (value: string | null) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const selected = value ? fromIso(value) : undefined;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        id={id}
        className={cn(
          buttonVariants({ variant: "outline", size: "lg" }),
          "w-full justify-start px-3 font-normal",
          !value && "text-muted-foreground",
        )}
      >
        <CalendarDaysIcon className="text-muted-foreground" />
        <span className="flex-1 text-left">{value ? formatDateRange(value, null) : placeholder}</span>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-2">
        <Calendar
          mode="single"
          locale={ko}
          selected={selected}
          defaultMonth={selected}
          onSelect={(date) => {
            onChange(date ? toIsoDate(date) : null);
            setOpen(false);
          }}
          className="[--cell-size:--spacing(10)]"
        />
        {value ? (
          <button
            type="button"
            onClick={() => {
              onChange(null);
              setOpen(false);
            }}
            className="inline-flex items-center gap-1 self-end px-2 py-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <XIcon className="size-3" /> 날짜 지우기
          </button>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
