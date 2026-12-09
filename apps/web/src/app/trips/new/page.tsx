import type { Metadata } from "next";
import Link from "next/link";
import { NewTripForm } from "./NewTripForm";

export const metadata: Metadata = { title: "새 여행 만들기", robots: { index: false } };

export default function NewTripPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 pt-6 pb-[calc(2rem+env(safe-area-inset-bottom))]">
      <Link href="/" className="text-sm text-text-muted">
        ← 처음으로
      </Link>
      <h1 className="mt-4 text-2xl font-bold">새 여행 만들기</h1>
      <p className="mt-1 text-sm text-text-muted">이름만 있으면 돼요. 나머지는 나중에 정해도 괜찮아요.</p>
      <NewTripForm />
    </main>
  );
}
