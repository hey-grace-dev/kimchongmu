"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * 달력(<Calendar className={calendarSizeClass} />)에 넘길 날짜 칸 크기.
 * 최대 40px, 좁은 휴대폰에서는 (화면 폭 − 좌우 여백 약 6rem) ÷ 7 로 줄어든다.
 */
export const calendarSizeClass = "bg-transparent p-0 [--cell-size:min(2.5rem,calc((100vw-6rem)/7))]";

/**
 * 날짜 칸 아래에 "펼쳐지는" 달력 상자.
 *
 * 처음에는 화면 위에 떠 있는 팝오버로 만들었는데, 휴대폰에서 날짜 칸이 화면 가운데쯤 있으면
 * 위·아래 어느 쪽에도 달력이 다 들어갈 자리가 없어 아래가 잘렸다(360px 폭 기준).
 * 페이지 안에 펼치면 달력도 페이지의 일부라서 스크롤로 다 볼 수 있고, 서랍(drawer) 안에서도 똑같이 동작한다.
 * 열리면 달력 전체가 보이도록 스크롤한다 (아래쪽이 화면 밖이면 끌어올림).
 */
export function CalendarPanel({ open, children }: { open: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [open]);

  if (!open) return null;
  return (
    <div ref={ref} className={cn("mt-2 flex flex-col items-center gap-1 rounded-lg border border-border bg-card p-2")}>
      {children}
    </div>
  );
}
