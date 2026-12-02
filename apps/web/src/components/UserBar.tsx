"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LogInIcon, LogOutIcon } from "lucide-react";
import { toast } from "sonner";
import { fetchMe, logout, type Me } from "@/lib/api";
import { forgetOfflineData } from "@/lib/offline";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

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

  if (state.kind === "loading") {
    return (
      <div className="flex h-8 items-center justify-end gap-2" aria-hidden>
        <Skeleton className="size-7 rounded-full" />
        <Skeleton className="h-4 w-16" />
      </div>
    );
  }

  if (state.kind === "guest") {
    return (
      <div className="flex h-8 items-center justify-end">
        <Link href="/login" className="inline-flex items-center gap-1 text-sm font-semibold text-primary">
          <LogInIcon className="size-4" /> 로그인
        </Link>
      </div>
    );
  }

  const { me } = state;
  return (
    <div className="flex h-8 items-center justify-end gap-2 text-sm">
      <Avatar size="sm" className="size-7">
        {me.avatarUrl ? <AvatarImage src={me.avatarUrl} alt="" /> : null}
        <AvatarFallback>{me.nickname.slice(0, 1)}</AvatarFallback>
      </Avatar>
      <span className="font-semibold">{me.nickname}님</span>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="로그아웃"
        onClick={async () => {
          await logout();
          await forgetOfflineData(); // 휴대폰에 저장해 둔 여행 데이터도 지운다
          setState({ kind: "guest" });
          toast("로그아웃했어요");
        }}
      >
        <LogOutIcon />
      </Button>
    </div>
  );
}
