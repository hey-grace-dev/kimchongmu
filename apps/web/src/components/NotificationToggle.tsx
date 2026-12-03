"use client";

import { useEffect, useState } from "react";
import { BellIcon, BellOffIcon } from "lucide-react";
import { toast } from "sonner";
import { readPushState, turnOffPush, turnOnPush, type PushState } from "@/lib/push";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { useMe } from "@/lib/expenseQueries";

/**
 * "알림 받기" 한 줄. 김총무 사용법 서랍의 단계 목록 끝에 같은 모양으로 들어간다.
 * 받는 알림: 누가 나에게 할 일을 맡겼을 때, 아침 9시에 마감 다가온 할 일·예약 누락(총무)
 * 서버에 알림 키가 없거나 이 브라우저가 알림을 못 받으면 아예 보이지 않는다.
 */
export function NotificationToggle({ className }: { className?: string }) {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  // 알림은 계정에 묶여 있어 로그인해야 켤 수 있다. 로그인 전에는 설명만 보여 준다
  const { data: me } = useMe();

  useEffect(() => {
    let alive = true;
    readPushState()
      .then((s) => alive && setState(s))
      .catch(() => alive && setState({ kind: "unsupported" }));
    return () => {
      alive = false;
    };
  }, []);

  if (!state || state.kind === "unsupported" || state.kind === "disabled") return null;

  async function toggle(on: boolean) {
    setBusy(true);
    try {
      const next = on ? await turnOnPush() : await turnOffPush();
      setState(next);
      if (next.kind === "on") toast.success("알림을 켰어요");
      else if (next.kind === "blocked") toast.error("알림이 차단돼 있어요. 브라우저 설정에서 허용해 주세요");
      else if (!on) toast("알림을 껐어요");
    } catch {
      toast.error("알림 설정을 바꾸지 못했어요");
    } finally {
      setBusy(false);
    }
  }

  const on = state.kind === "on";
  return (
    <div className={cn("flex items-center gap-4", className)} aria-label="알림">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-point-soft text-point-strong">
        {on ? <BellIcon className="size-5" /> : <BellOffIcon className="size-5" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-base font-semibold">{on ? "알림 받는 중" : "알림 받기"}</p>
        <p className="mt-0.5 text-sm break-keep text-text-muted">
          {state.kind === "needs-install"
            ? "아이폰은 '홈 화면에 추가' 후 켤 수 있어요"
            : state.kind === "blocked"
              ? "브라우저 설정에서 알림을 허용해 주세요"
              : me
                ? "할 일·마감을 알려 드려요"
                : "로그인하면 할 일·마감을 알려 드려요"}
        </p>
      </div>
      {me && (state.kind === "on" || state.kind === "off") ? (
        <Button size="sm" variant={on ? "outline" : "default"} disabled={busy} onClick={() => void toggle(!on)}>
          {busy ? <Spinner /> : null}
          {on ? "끄기" : "켜기"}
        </Button>
      ) : null}
    </div>
  );
}
