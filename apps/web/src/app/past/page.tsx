import type { Metadata } from "next";
import { PastTrips } from "./PastTrips";

export const metadata: Metadata = { title: "지난 여행", robots: { index: false } };

export default function PastPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 pt-6 pb-[calc(2rem+env(safe-area-inset-bottom))]">
      <PastTrips />
    </main>
  );
}
