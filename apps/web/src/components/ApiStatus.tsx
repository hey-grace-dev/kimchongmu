"use client";

import { useEffect, useState } from "react";
import { apiFetch, type HealthResponse } from "@/lib/api";

type State = { kind: "loading" } | { kind: "ok"; version: string } | { kind: "down" };

/** 개발 중 서버 연결 상태를 보여주는 작은 배지. */
export function ApiStatus() {
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    apiFetch<HealthResponse>("/api/health")
      .then((h) => !cancelled && setState({ kind: "ok", version: h.version }))
      .catch(() => !cancelled && setState({ kind: "down" }));
    return () => {
      cancelled = true;
    };
  }, []);

  const label =
    state.kind === "loading"
      ? "서버 확인 중"
      : state.kind === "ok"
        ? `서버 연결됨 · v${state.version}`
        : "서버 연결 안 됨";
  const dot =
    state.kind === "ok" ? "bg-primary" : state.kind === "down" ? "bg-danger" : "bg-text-subtle";

  return (
    <span className="inline-flex items-center gap-2 text-xs text-text-muted" role="status">
      <span className={`size-2 rounded-full ${dot}`} aria-hidden />
      {label}
    </span>
  );
}
