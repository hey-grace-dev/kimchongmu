import { useState } from "react";

/**
 * 한 번이라도 열린 적이 있으면 true. 무거운 서랍·확인창을 "처음 열 때" 불러오고(next/dynamic),
 * 그 뒤로는 계속 그려 두어 닫힐 때 애니메이션이 끊기지 않게 할 때 쓴다.
 */
export function useOpenedOnce(open: boolean) {
  const [opened, setOpened] = useState(open);
  if (open && !opened) setOpened(true); // 그리는 중에 자기 상태를 맞추는 React 권장 방식 (effect보다 한 번 덜 그린다)
  return opened || open;
}
