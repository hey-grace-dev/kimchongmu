import type { Metadata } from "next";
import { Wordmark } from "@/components/brand/Brand";
import Link from "next/link";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { tripSubtitle } from "@/lib/format";
import { getInvite } from "./data";
import { JoinButton } from "./JoinButton";

/**
 * 카톡 미리보기에 쓰이는 제목·설명.
 * 미리보기 이미지는 같은 폴더의 opengraph-image.tsx가 만들고, Next.js가 og:image로 자동 연결한다.
 */
export async function generateMetadata({ params }: PageProps<"/invite/[code]">): Promise<Metadata> {
  const { code } = await params;
  const invite = await getInvite(code);
  if (!invite) return { title: "초대 링크를 찾을 수 없어요", robots: { index: false, follow: false } };

  const title = `${invite.title}에 초대받았어요`;
  const description = tripSubtitle(invite) || `${invite.organizerNickname}님이 여행에 초대했어요`;
  return {
    title,
    description,
    openGraph: { title, description, type: "website", locale: "ko_KR", siteName: "김총무" },
    // 초대 코드가 검색 결과에 남지 않게. (robots.txt로 막으면 카톡 미리보기 봇까지 막혀서 이렇게 한다)
    robots: { index: false, follow: false },
  };
}

export default function InvitePage({ params, searchParams }: PageProps<"/invite/[code]">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 pt-14 pb-[calc(2rem+env(safe-area-inset-bottom))]">
      <Wordmark className="h-7" priority />
      {/* 주소 값(params)과 API 결과는 요청 때 정해지므로 Suspense 안에서 불러온다 */}
      <Suspense
        fallback={
          <div aria-busy="true" aria-label="초대 정보 불러오는 중">
            <Skeleton className="mt-6 h-4 w-40" />
            <Skeleton className="mt-3 h-9 w-3/4" />
            <Skeleton className="mt-3 h-4 w-1/2" />
          </div>
        }
      >
        <InviteContent params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function InviteContent({
  params,
  searchParams,
}: Pick<PageProps<"/invite/[code]">, "params" | "searchParams">) {
  const { code } = await params;
  const { join } = await searchParams;
  const invite = await getInvite(code);

  if (!invite) {
    return (
      <div className="mt-6">
        <h1 className="text-2xl font-bold">초대 링크를 찾을 수 없어요</h1>
        <p className="mt-2 text-text-muted">링크가 잘렸거나 잘못 복사된 것 같아요. 총무에게 다시 받아 주세요.</p>
        <Link href="/" className="mt-6 inline-block text-sm font-semibold text-primary">
          김총무 처음으로
        </Link>
      </div>
    );
  }

  const subtitle = tripSubtitle(invite);
  return (
    <>
      <p className="mt-6 text-text-muted">{invite.organizerNickname}님이 여행에 초대했어요</p>
      <h1 className="mt-1 text-3xl leading-tight font-bold">{invite.title}</h1>
      {subtitle ? <p className="mt-2 text-text-muted">{subtitle}</p> : null}
      <p className="mt-1 text-sm text-text-subtle">지금 {invite.memberCount}명이 함께해요</p>

      <div className="mt-auto pt-10">
        <JoinButton code={code.toUpperCase()} autoJoin={join === "1"} />
        <p className="mt-3 text-center text-xs text-text-subtle">앱 설치 없이 카카오 로그인 한 번이면 돼요</p>
      </div>
    </>
  );
}
