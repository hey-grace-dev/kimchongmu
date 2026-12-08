"use client";

import { useRef } from "react";
import { useSwipeable } from "react-swipeable";

/**
 * 손짓을 다른 곳이 써야 하는 자리. 여기서 시작한 손짓은 탭을 넘기지 않는다.
 * - 지도(끌어서 옮기기), 밀면 버튼이 나오는 카드, 끌어 옮기기 손잡이, 가로로 스크롤하는 줄, 슬라이드(carousel), 서랍·팝업, 입력칸
 * - 그 밖에 따로 막고 싶은 곳은 data-no-tab-swipe를 붙인다
 */
const OWN_GESTURE = [
  "[data-no-tab-swipe]",
  "[data-swipe-row]",
  ".maplibregl-map",
  "[data-slot=carousel]",
  "[role=tablist]",
  "[role=dialog]",
  "input",
  "textarea",
].join(",");

/** 이미 어느 밀기 영역이 처리한 손짓 (같은 touchend가 바깥 영역으로도 올라가므로 한 번만 넘기게) */
const handled = new WeakSet<object>();

/**
 * 휴대폰에서 좌우로 밀면 옆 탭으로 넘긴다 (react-swipeable).
 * 왼쪽으로 밀면 다음 탭, 오른쪽으로 밀면 이전 탭.
 * 세로 스크롤을 방해하지 않게, 가로로 충분히(60px 이상, 세로보다 훨씬 크게) 민 것만 센다.
 *
 * 화면 안의 탭(목록/지도, 예약·할 일/준비물, 날짜 탭 등)에만 쓴다. 아래 탭 메뉴는 눌러서만 옮긴다.
 * 밀기 영역이 겹치면 안쪽부터: 안쪽이 넘길 수 있으면 안쪽만 넘기고, 끝이라 못 넘기면 바깥이 넘긴다.
 *
 * 사용: const swipe = useTabSwipe(["list", "map"], view, setView); <div {...swipe}>탭 내용</div>
 */
export function useTabSwipe<T>(tabs: readonly T[], value: T, onChange: (next: T, dir: "left" | "right") => void) {
  const ignored = useRef(false);
  const swipe = useSwipeable({
    onSwipeStart: ({ event }) => {
      const target = event.target as Element | null;
      ignored.current = !!target?.closest?.(OWN_GESTURE);
    },
    onSwiped: ({ dir, absX, absY, event }) => {
      if (ignored.current || handled.has(event) || (dir !== "Left" && dir !== "Right")) return;
      if (absX < 60 || absX < absY * 1.5) return;
      const at = tabs.indexOf(value);
      if (at < 0) return;
      const next = at + (dir === "Left" ? 1 : -1);
      if (next < 0 || next >= tabs.length) return; // 끝: 바깥 영역에 맡긴다
      handled.add(event);
      onChange(tabs[next], dir === "Left" ? "left" : "right");
    },
    trackTouch: true,
    trackMouse: false,
    preventScrollOnSwipe: false,
  });
  return { ...swipe, "data-tab-swipe": "" };
}
