"use client";

import { Share2Icon } from "lucide-react";
import { shareInvite } from "@/lib/invite";
import { Button } from "@/components/ui/button";

/** 초대 링크 공유 버튼 (휴대폰은 공유 시트, PC는 링크 복사) */
export function InviteShare({ code, title }: { code: string; title: string }) {
  return (
    <div className="flex flex-col gap-2">
      <Button size="lg" className="w-full" onClick={() => void shareInvite(code, title)}>
        <Share2Icon /> 친구 초대하기
      </Button>
      <p className="text-center text-xs text-text-subtle">초대 코드 {code}</p>
    </div>
  );
}
