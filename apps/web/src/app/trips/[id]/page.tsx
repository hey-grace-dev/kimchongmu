import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { TripView } from "./TripView";

export const metadata: Metadata = { title: "여행" };

/**
 * 여행 정보는 로그인한 멤버만 볼 수 있어서, 브라우저(클라이언트)에서 로그인 쿠키와 함께 불러온다.
 * params(주소의 [id])는 요청 때 정해지는 값이라 <Suspense> 안에서 꺼낸다 (cacheComponents 규칙).
 */
export default function TripPage({ params }: PageProps<"/trips/[id]">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 pt-6 pb-[calc(2rem+env(safe-area-inset-bottom))]">
      <Suspense fallback={<Skeleton className="h-8 w-3/4" />}>
        <TripView params={params} />
      </Suspense>
    </main>
  );
}
