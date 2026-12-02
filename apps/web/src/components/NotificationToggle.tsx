"use client";

import { useEffect, useState } from "react";
import { BellIcon, BellOffIcon } from "lucide-react";
import { toast } from "sonner";
import { readPushState, turnOffPush, turnOnPush, type PushState } from "@/lib/push";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

/**
 * "알림 받기" 한 줄. 여행 첫 화면 아래에 둔다.
 * 받는 알림: 누가 나에게 할 일을 맡겼을 때, 아침 9시에 마감 다가온 할 일·예약 누락(총무)
 * 서버에 알림 키가 없거나 이 브라우저가 알림을 못 받으면 아예 보이지 않는다.
 */
export function NotificationToggle() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);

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
    <section className="mt-8 flex items-center gap-3 rounded-lg border border-border bg-card p-4" aria-label="알림">
      {on ? <BellIcon className="size-5 shrink-0 text-primary" /> : <BellOffIcon className="size-5 shrink-0 text-muted-foreground" />}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{on ? "알림 받는 중" : "알림 받기"}</p>
        <p className="text-xs text-muted-foreground">
          {state.kind === "needs-install"
            ? "아이폰은 Safari 공유 버튼 → '홈 화면에 추가' 후, 홈 화면의 김총무에서 켤 수 있어요"
            : state.kind === "blocked"
              ? "이 브라우저에서 알림이 차단돼 있어요. 설정에서 허용해 주세요"
              : "할 일을 맡았을 때, 마감이 다가올 때 알려 드려요"}
        </p>
      </div>
      {state.kind === "on" || state.kind === "off" ? (
        <Button size="sm" variant={on ? "outline" : "default"} disabled={busy} onClick={() => void toggle(!on)}>
          {busy ? <Spinner /> : null}
          {on ? "끄기" : "켜기"}
        </Button>
      ) : null}
    </section>
  );
}
