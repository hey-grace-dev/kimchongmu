import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { KakaoLoginButton } from "@/components/KakaoLoginButton";
import { Character, Wordmark } from "@/components/brand/Brand";

export const metadata: Metadata = { title: "로그인", robots: { index: false } };

// 서버가 로그인 실패 시 /login?error=... 로 돌려보낸다
const errorMessages: Record<string, string> = {
  cancelled: "카카오 로그인을 취소했어요.",
  state: "로그인 요청이 만료됐어요. 다시 시도해 주세요.",
  kakao: "카카오와 연결하지 못했어요. 잠시 후 다시 시도해 주세요.",
};

type SearchParams = PageProps<"/login">["searchParams"];

/**
 * 이 프로젝트는 cacheComponents가 켜져 있어서, 주소 값(searchParams)을 읽는 부분은
 * 반드시 <Suspense> 안에 둬야 한다. 그래야 제목·설명 같은 고정된 부분은 미리 만들어져 바로 뜨고,
 * 주소에 따라 달라지는 오류 문구와 버튼만 요청 때 채워진다.
 */
export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 pt-14 pb-[calc(2rem+env(safe-area-inset-bottom))]">
      <Link href="/" className="self-start" aria-label="김총무 처음으로">
        <Wordmark className="h-7" priority />
      </Link>
      <Character className="mt-10 w-32" priority />
      <h1 className="mt-6 text-3xl leading-tight font-bold">
        카카오 계정으로
        <br />
        바로 시작해요
      </h1>
      <p className="mt-3 text-text-muted">따로 가입할 필요 없어요. 닉네임과 프로필 사진만 받아요.</p>

      <Suspense fallback={<div className="mt-auto h-12 pt-10" />}>
        <LoginActions searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

/** Next.js 16에서는 searchParams가 Promise라서 await로 꺼낸다 */
async function LoginActions({ searchParams }: { searchParams: SearchParams }) {
  const { error, next } = await searchParams;
  const message = typeof error === "string" ? errorMessages[error] : undefined;
  const nextPath = typeof next === "string" ? next : "/";

  return (
    <>
      {message ? (
        <p role="alert" className="mt-6 rounded-md bg-danger/10 px-4 py-3 text-sm text-danger">
          {message}
        </p>
      ) : null}
      <div className="mt-auto pt-10">
        <KakaoLoginButton next={nextPath} />
        <p className="mt-3 text-center text-xs text-muted-foreground">
          로그인하면{" "}
          <Link href="/privacy" className="underline">
            개인정보 처리방침
          </Link>
          에 동의하는 것으로 봐요.
        </p>
      </div>
    </>
  );
}
