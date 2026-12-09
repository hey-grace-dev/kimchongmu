"use client";

import { useEffect } from "react";
import { reportError } from "@/lib/monitoring";

/**
 * 맨 바깥(레이아웃)까지 오류가 났을 때의 마지막 화면. 레이아웃·글꼴·스타일을 못 쓸 수 있어 아주 단순하게 그린다.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => reportError(error), [error]);
  return (
    <html lang="ko">
      <body style={{ fontFamily: "system-ui, sans-serif", textAlign: "center", padding: "80px 20px", color: "#0f172a" }}>
        <h1 style={{ fontSize: 18 }}>김총무를 불러오지 못했어요</h1>
        <p style={{ fontSize: 14, color: "#475569" }}>잠시 뒤 다시 시도해 주세요.</p>
        <button
          onClick={reset}
          style={{ marginTop: 24, padding: "12px 24px", borderRadius: 12, border: 0, background: "#001850", color: "#fff", fontSize: 15 }}
        >
          다시 시도
        </button>
      </body>
    </html>
  );
}
