import { Suspense } from "react";
import type { Metadata } from "next";
import { ExploreView } from "./ExploreView";

/** 여행 멤버만 보는 화면이라 미리 그려 둘 수 없다 (다른 탭과 같은 이유) */
export const instant = false;

export const metadata: Metadata = { title: "지도에서 찾기" };

export default function ExplorePage() {
  // 화면이 주소의 ?day= 를 읽어서 Suspense로 감싼다 (Next.js 규칙). 일정 모드는 itinerary/find 로 들어온다
  return (
    <Suspense>
      <ExploreView />
    </Suspense>
  );
}
