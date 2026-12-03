import { Suspense } from "react";
import type { Metadata } from "next";
import { ExploreView } from "../../explore/ExploreView";

/** 여행 멤버만 보는 화면이라 미리 그려 둘 수 없다 (다른 탭과 같은 이유) */
export const instant = false;

export const metadata: Metadata = { title: "일정에 넣을 곳 찾기" };

/**
 * 일정 추가 → 지도에서 장소 찾기 (?day=2027-01-10). 지도에서 찾기 화면을 "그날 일정에 넣기" 모드로 쓴다.
 * 주소를 일정 아래에 둬서 아래 탭은 "일정"이 켜진다.
 */
export default function FindForItineraryPage() {
  return (
    <Suspense>
      <ExploreView />
    </Suspense>
  );
}
