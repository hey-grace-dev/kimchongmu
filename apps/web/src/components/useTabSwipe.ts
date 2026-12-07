"use client";

import { useCallback, useRef } from "react";
import { useSwipeable } from "react-swipeable";

/**
 * 손짓을 다른 곳이 써야 하는 자리. 여기서 시작한 손짓은 탭을 넘기지 않는다.
 * - 지도(끌어서 옮기기), 밀면 버튼이 나오는 카드, 끌어 옮기기 손잡이, 가로로 스크롤하는 줄, 슬라이드(carousel), 입력칸
 * - 그 밖에 따로 막고 싶은 곳은 data-no-tab-swipe를 붙인다
 */
const OWN_GESTURE = [
  "[data-no-tab-swipe]",
  "[data-swipe-row]",
  ".maplibregl-map",
  "[data-slot=carousel]",
  "[role=tablist]",
  "input",
  "textarea",
].join(",");

/**
 * 휴대폰에서 탭 내용을 좌우로 밀면 옆 탭으로 넘긴다 (react-swipeable).
 * 왼쪽으로 밀면 다음 탭, 오른쪽으로 밀면 이전 탭. 첫·마지막 탭에서는 더 넘어가지 않는다.
 * 세로 스크롤을 방해하지 않게, 가로로 충분히(60px 이상, 세로보다 훨씬 크게) 민 것만 센다.
 *
 * 사용: const swipe = useTabSwipe(["list", "map"], view, setView); <div {...swipe}>탭 내용</div>
 */
export function useTabSwipe<T>(tabs: readonly T[], value: T, onChange: (next: T) => void) {
  const ignored = useRef(false);
  const own = useRef<HTMLElement | null>(null);
  const { ref, ...handlers } = useSwipeable({
    onSwipeStart: ({ event }) => {
      const target = event.target as Element | null;
      // 밀기 영역 안에 또 밀기 영역이 있으면(일정 목록·지도 안의 날짜 넘기기) 안쪽만 넘긴다
      ignored.current = !!target?.closest?.(OWN_GESTURE) || target?.closest?.("[data-tab-swipe]") !== own.current;
    },
    onSwiped: ({ dir, absX, absY }) => {
      if (ignored.current || (dir !== "Left" && dir !== "Right")) return;
      if (absX < 60 || absX < absY * 1.5) return;
      const next = tabs.indexOf(value) + (dir === "Left" ? 1 : -1);
      if (next >= 0 && next < tabs.length) onChange(tabs[next]);
    },
    trackTouch: true,
    trackMouse: false,
    preventScrollOnSwipe: false,
  });
  // 렌더마다 새 함수를 주면 react-swipeable이 매번 이벤트를 다시 붙이므로 고정한다
  const setRef = useCallback(
    (el: HTMLElement | null) => {
      own.current = el;
      ref(el);
    },
    [ref],
  );
  return { ...handlers, "data-tab-swipe": "", ref: setRef };
}
