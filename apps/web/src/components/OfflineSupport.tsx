"use client";

import { useEffect } from "react";
import { WifiOffIcon } from "lucide-react";
import { registerServiceWorker, useOnline } from "@/lib/offline";

/**
 * 앱 전체에 한 번: 서비스 워커를 등록하고, 연결이 끊기면 위쪽에 안내 띠를 보여준다.
 * 띠는 화면을 가리지 않게 얇게, 스크린 리더가 읽도록 role="status".
 */
export function OfflineSupport() {
  const online = useOnline();
  useEffect(() => registerServiceWorker(), []);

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
