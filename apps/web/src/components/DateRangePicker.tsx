"use client";

import { useState } from "react";
import type { DateRange } from "react-day-picker";
import { ko } from "react-day-picker/locale";
import { CalendarDaysIcon, XIcon } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatDateRange } from "@/lib/format";

/** Date → "2027-01-10" (서버가 받는 형식). toISOString()은 UTC라 한국 시간에서 하루가 밀릴 수 있어 직접 만든다. */
export function toIsoDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * 여행 기간 고르기 (range picker)
 * - 칸을 누르면 달력이 열리고, 가는 날 → 오는 날 순서로 두 번 누르면 기간이 정해진다.
 * - 고른 값은 화면에 보이지 않는 input(name="startDate"/"endDate")에도 넣어서,
 *   감싸는 <form>이 FormData로 그대로 읽을 수 있게 했다.
 */
export function DateRangePicker({ id }: { id?: string }) {
  const [range, setRange] = useState<DateRange | undefined>();
  const [open, setOpen] = useState(false);

  const start = range?.from ? toIsoDate(range.from) : "";
  const end = range?.to ? toIsoDate(range.to) : "";
  const label = formatDateRange(start || null, end || null);
  // 이 달력은 첫 번째 누름을 "가는 날 = 오는 날"로 기록한다. 그 상태면 오는 날을 고르라고 안내한다.
  const pickingEnd = Boolean(range?.from && (!range.to || range.from.getTime() === range.to.getTime()));

  return (
    <>
      <input type="hidden" name="startDate" value={start} />
      <input type="hidden" name="endDate" value={end} />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          id={id}
          className={cn(
            buttonVariants({ variant: "outline", size: "lg" }),
            "w-full justify-start px-3 font-normal",
            !label && "text-muted-foreground",
          )}
        >
          <CalendarDaysIcon className="text-muted-foreground" />
          <span className="flex-1 text-left">{label ?? "날짜를 골라 주세요"}</span>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto p-2">
          <p className="px-2 pt-1 text-xs text-muted-foreground">
            {pickingEnd ? "오는 날을 눌러 주세요 · 당일치기면 그대로 두세요" : "가는 날을 눌러 주세요"}
          </p>
          <Calendar
            mode="range"
            locale={ko}
            selected={range}
            onSelect={(next) => {
              setRange(next);
              // 오는 날까지 고르면 달력을 닫는다 (같은 날을 두 번 누르면 당일치기)
              if (next?.from && next?.to && next.from.getTime() !== next.to.getTime()) setOpen(false);
            }}
            defaultMonth={range?.from}
            numberOfMonths={1}
            className="[--cell-size:--spacing(10)]"
          />
          {range?.from ? (
            <button
              type="button"
              onClick={() => setRange(undefined)}
              className="inline-flex items-center gap-1 self-end px-2 py-1 text-xs text-muted-foreground hover:text-foreground"
            >
              <XIcon className="size-3" /> 날짜 지우기
            </button>
          ) : null}
        </PopoverContent>
      </Popover>
    </>
  );
}
