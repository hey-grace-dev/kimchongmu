"use client";

import { useRef, useState, type ComponentProps, type PointerEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** 동그란 버튼(48px) 하나가 차지하는 너비. 버튼이 여럿이면 그만큼 더 밀린다 */
const SLOT = 60;

/**
 * 왼쪽으로 밀면 카드가 통째로 밀리고, 오른쪽 빈자리에 동그란 버튼(action)이 떠오르는 줄.
 * 버튼은 민 만큼 점점 커지고 진해진다.
 * - 가로로 민 것만 처리하고, 세로로 움직이면 그냥 화면이 스크롤되게 둔다(touch-action: pan-y).
 * - 절반 넘게 밀고 놓으면 열리고, 덜 밀면 제자리로.
 * - 밀다가 놓았을 때나, 열린 상태에서 누르면 링크로 넘어가지 않고 닫기만 한다.
 */
export function SwipeRow({
  open,
  onOpenChange,
  actions,
  count = 1,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 밀었을 때 오른쪽에 뜨는 동그란 버튼(들). SwipeAction을 쓴다 */
  actions: ReactNode;
  /** 버튼 개수 (밀리는 거리) */
  count?: number;
  children: ReactNode;
}) {
  const actionWidth = SLOT * count + 12;
  const [dragX, setDragX] = useState<number | null>(null);
  const gesture = useRef<{ x: number; y: number; from: number; horizontal: boolean | null; moved: boolean } | null>(null);
  const swallowClick = useRef(false);

  const offset = dragX ?? (open ? -actionWidth : 0);
  // 0(안 밀림) ~ 1(다 밀림). 동그란 버튼의 크기·진하기에 쓴다
  const progress = Math.min(1, -offset / actionWidth);

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    gesture.current = { x: e.clientX, y: e.clientY, from: open ? -actionWidth : 0, horizontal: null, moved: false };
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (g.horizontal === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      g.horizontal = Math.abs(dx) > Math.abs(dy);
      if (!g.horizontal) return;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    if (!g.horizontal) return;
    g.moved = true;
    // 오른쪽으로는 안 밀리고, 왼쪽으로는 버튼 너비보다 조금 더(고무줄처럼)까지만
    setDragX(Math.max(-actionWidth * 1.25, Math.min(0, g.from + dx)));
  }

  function onPointerEnd() {
    const g = gesture.current;
    gesture.current = null;
    if (!g?.moved || dragX === null) {
      setDragX(null);
      return;
    }
    swallowClick.current = true;
    onOpenChange(dragX < -actionWidth / 2);
    setDragX(null);
  }

  return (
    <div data-swipe-row className="relative overflow-hidden">
      {/* 카드 뒤 오른쪽 자리. 안 밀렸을 때는 투명·작게, 밀수록 커지며 나타난다 (키보드로 닿으면 줄이 열린다) */}
      <div
        className={cn(
          "absolute inset-y-0 right-0 flex items-center justify-center gap-3 pl-3",
          dragX === null && "transition-[opacity,transform] duration-200",
        )}
        style={{ width: actionWidth, opacity: progress, transform: `scale(${0.6 + 0.4 * progress})`, transformOrigin: "right center" }}
      >
        {actions}
      </div>
      <div
        className="relative touch-pan-y select-none"
        style={{
          transform: `translateX(${offset}px)`,
          transition: dragX === null ? "transform 200ms ease-out" : "none",
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClickCapture={(e) => {
          if (swallowClick.current || open) {
            e.preventDefault();
            e.stopPropagation();
            if (!swallowClick.current) onOpenChange(false);
          }
          swallowClick.current = false;
        }}
      >
        {children}
      </div>
    </div>
  );
}

type Tone = "danger" | "primary" | "point";
const actionClass = (tone: Tone, className?: string) =>
  cn(
    "flex size-12 shrink-0 items-center justify-center rounded-full shadow-md active:scale-95 [&_svg]:size-5",
    tone === "danger" && "bg-danger text-white",
    tone === "primary" && "bg-primary text-on-primary",
    tone === "point" && "bg-point text-on-point",
    className,
  );

/** 밀기 줄의 동그란 링크 (바깥 앱·사이트로 여는 것. 예: 구글 지도 길찾기) */
export function SwipeLink({ tone = "primary", className, ...props }: ComponentProps<"a"> & { tone?: Tone }) {
  return <a target="_blank" rel="noopener noreferrer" {...props} className={actionClass(tone, className)} />;
}

/** 밀기 줄의 동그란 버튼. tone: danger(빨강) / primary(남색) / point(살구) */
export function SwipeAction({
  tone = "danger",
  className,
  ...props
}: ComponentProps<"button"> & { tone?: Tone }) {
  return <button type="button" {...props} className={actionClass(tone, className)} />;
}
