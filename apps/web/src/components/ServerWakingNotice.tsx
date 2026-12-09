"use client";

import { useEffect, useState } from "react";
import { Spinner } from "@/components/ui/spinner";

/**
 * API 응답이 몇 초 넘게 늦을 때만 보이는 안내.
 * API 서버(Render 무료)는 쉬다가 처음 요청을 받으면 깨어나는 데 30초~1분이 걸린다.
 * 빈 화면만 보면 고장 난 줄 알고 나가기 쉬우니, 기다리면 된다는 것을 알려 준다.
 */
export function ServerWakingNotice({ afterMs = 4000 }: { afterMs?: number }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setShow(true), afterMs);
    return () => clearTimeout(id);
  }, [afterMs]);
  if (!show) return null;
  return (
    <p role="status" className="mt-3 flex items-center justify-center gap-2 text-sm text-text-muted break-keep">
      <Spinner className="size-4" /> 서버를 깨우는 중이에요. 처음엔 30초쯤 걸릴 수 있어요
    </p>
  );
}
