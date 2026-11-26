"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { fetchMe, logout, type Me } from "@/lib/api";

type State = { kind: "loading" } | { kind: "guest" } | { kind: "user"; me: Me };

/**
 * 화면 위쪽의 로그인 상태 표시.
 * 로그인 쿠키는 httpOnly라 자바스크립트가 직접 읽을 수 없다.
 * 그래서 서버에 /api/me 를 물어봐서 "누구로 로그인했는지"를 알아낸다.
 */
export function UserBar() {
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    fetchMe()
      .then((me) => !cancelled && setState(me ? { kind: "user", me } : { kind: "guest" }))
      .catch(() => !cancelled && setState({ kind: "guest" }));
    return () => {
      cancelled = true;
    };
  }, []);

  if (state.kind === "loading") return <div className="h-8" aria-hidden />;

  if (state.kind === "guest") {
    return (
      <div className="flex h-8 items-center justify-end">
        <Link href="/login" className="text-sm font-semibold text-primary">
          로그인
        </Link>
      </div>
    );
  }

  const { me } = state;
  return (
    <div className="flex h-8 items-center justify-end gap-2 text-sm">
      {me.avatarUrl ? (
        // 카카오 프로필 이미지는 외부 주소라 next/image 대신 img를 쓴다
        // eslint-disable-next-line @next/next/no-img-element
        <img src={me.avatarUrl} alt="" className="size-7 rounded-full object-cover" />
      ) : null}
      <span className="font-semibold">{me.nickname}님</span>
      <button
        type="button"
        className="text-text-muted hover:text-text"
        onClick={async () => {
          await logout();
          setState({ kind: "guest" });
        }}
      >
        로그아웃
      </button>
    </div>
  );
}
