import { Character } from "@/components/brand/Brand";

/** 오류·없는 주소 화면의 공통 모양: 캐릭터 + 제목 + 설명 + 버튼 자리 */
export function StatusPage({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-5 py-16 text-center">
      <Character className="w-28" />
      <h1 className="mt-5 text-lg font-bold">{title}</h1>
      <p className="mt-1 text-sm text-text-muted break-keep">{body}</p>
      <div className="mt-6 flex w-full flex-col gap-2">{children}</div>
    </main>
  );
}
