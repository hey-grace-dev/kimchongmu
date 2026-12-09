"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { WifiOffIcon } from "lucide-react";
import { toast } from "sonner";
import { registerServiceWorker, useOnline } from "@/lib/offline";
import { flushPendingExpenses } from "@/lib/pendingExpenses";

/**
 * 앱 전체에 한 번: 서비스 워커를 등록하고, 연결이 끊기면 위쪽에 안내 띠를 보여준다.
 * 연결이 돌아오면(앱을 열 때·online·화면 복귀) 끊긴 동안 기록한 지출을 보낸다.
 * 띠는 화면을 가리지 않게 얇게, 스크린 리더가 읽도록 role="status".
 */
export function OfflineSupport() {
  const online = useOnline();
  const qc = useQueryClient();
  useEffect(() => registerServiceWorker(), []);
  useEffect(() => {
    if (!online) return;
    void flushPendingExpenses(qc).then(([sent, rejected]) => {
      if (sent > 0) toast.success(`저장해 둔 지출 ${sent}건을 보냈어요`);
      if (rejected > 0) toast.error(`저장해 둔 지출 ${rejected}건은 보내지 못했어요. 다시 기록해 주세요`);
    });
  }, [online, qc]);

  if (online) return null;
  return (
    <div
      role="status"
      className="sticky top-0 z-40 flex items-center justify-center gap-2 bg-foreground px-4 py-2 pt-[calc(0.5rem+env(safe-area-inset-top))] text-xs font-medium text-background"
    >
      <WifiOffIcon className="size-3.5 shrink-0" />
      인터넷 연결이 없어요. 휴대폰에 저장해 둔 내용을 보여드려요.
    </div>
  );
}
