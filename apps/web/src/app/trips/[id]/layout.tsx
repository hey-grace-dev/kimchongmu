import type { Metadata } from "next";
import { Suspense } from "react";
import { TripShell, TripSkeleton } from "./TripShell";

/**
 * 여행 화면의 탭(장소 / 일정 / 할 일 / 정산)이 함께 쓰는 레이아웃.
 * 여행 정보는 로그인한 멤버만 볼 수 있어서, 브라우저(클라이언트)에서 로그인 쿠키와 함께 불러온다.
 * params(주소의 [id])는 요청 때 정해지는 값이라 <Suspense> 안에서 꺼낸다 (cacheComponents 규칙).
 * 아래 탭 막대에 가리지 않게 아래 여백을 넉넉히 둔다.
 */
/** 로그인한 멤버만 보는 화면이라 검색에 나오지 않게 */
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function TripLayout({ params, children }: LayoutProps<"/trips/[id]">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 pt-6 pb-[calc(5rem+env(safe-area-inset-bottom))]">
      <Suspense fallback={<TripSkeleton />}>
        <TripShell params={params}>{children}</TripShell>
      </Suspense>
    </main>
  );
}
