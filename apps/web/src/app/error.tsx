"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { StatusPage } from "@/components/StatusPage";
import { reportError } from "@/lib/monitoring";

/**
 * 화면을 그리다 오류가 나면 이 화면으로 바뀐다 (레이아웃·위쪽 띠는 그대로).
 * "다시 시도"는 이 부분만 다시 그린다. 오류는 오류 알림(Sentry)이 켜져 있으면 보낸다.
 */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => reportError(error), [error]);
  return (
    <StatusPage title="화면을 보여 주지 못했어요" body="잠시 뒤 다시 시도해 주세요. 계속되면 처음 화면에서 다시 들어와 주세요.">
      <Button size="lg" className="w-full" onClick={reset}>
        다시 시도
      </Button>
      <Link href="/" className={buttonVariants({ size: "lg", variant: "outline", className: "w-full" })}>
        처음으로
      </Link>
    </StatusPage>
  );
}
