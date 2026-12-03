"use client";

import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { LogInIcon, LogOutIcon } from "lucide-react";
import { toast } from "sonner";
import { logout } from "@/lib/api";
import { useMe } from "@/lib/expenseQueries";
import { forgetOfflineData } from "@/lib/offline";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * 화면 위쪽의 로그인 상태 표시.
 * 로그인 쿠키는 httpOnly라 자바스크립트가 직접 읽을 수 없다.
 * 그래서 서버에 /api/me 를 물어봐서 "누구로 로그인했는지"를 알아낸다.
 */
export function UserBar() {
  const qc = useQueryClient();
  const { data: me, isPending } = useMe();

  if (isPending) {
    return (
      <div className="flex h-8 items-center justify-end gap-2" aria-hidden>
        <Skeleton className="size-7 rounded-full" />
        <Skeleton className="h-4 w-16" />
      </div>
    );
  }

  if (!me) {
    return (
      <div className="flex h-8 items-center justify-end">
        <Link href="/login" className="inline-flex items-center gap-1 text-sm font-semibold text-primary">
          <LogInIcon className="size-4" /> 로그인
        </Link>
      </div>
    );
  }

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
          // 첫 화면이 바로 로그인 버튼으로 바뀌게 로그인 정보·여행 목록을 비운다
          qc.setQueryData(["me"], null);
          qc.removeQueries({ queryKey: ["my-trips"] });
          toast("로그아웃했어요");
        }}
      >
        <LogOutIcon />
      </Button>
    </div>
  );
}
