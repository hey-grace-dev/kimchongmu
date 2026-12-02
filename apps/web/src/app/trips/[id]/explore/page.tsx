import type { Metadata } from "next";
import { ExploreView } from "./ExploreView";

/** 여행 멤버만 보는 화면이라 미리 그려 둘 수 없다 (다른 탭과 같은 이유) */
export const instant = false;

export const metadata: Metadata = { title: "지도에서 찾기" };

export default function ExplorePage() {
  return <ExploreView />;
}
