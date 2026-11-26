"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, joinInvite, kakaoLoginUrl } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

/**
 * 참여하기 버튼
 * 1. 참여 API를 부른다.
 * 2. 로그인이 안 돼 있으면(401) 카카오 로그인으로 보내면서, 돌아올 주소를 "/invite/코드?join=1"로 둔다.
 * 3. 로그인 후 돌아오면 join=1 덕분에 autoJoin이 켜져서, 버튼을 다시 누르지 않아도 바로 참여된다.
 */
export function JoinButton({ code, autoJoin }: { code: string; autoJoin: boolean }) {
  const router = useRouter();
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  const join = useCallback(async () => {
    setJoining(true);
    setError(null);
    try {
      const { tripId } = await joinInvite(code);
      router.replace(`/trips/${tripId}`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        window.location.href = kakaoLoginUrl(`/invite/${code}?join=1`);
        return;
      }
      setError("참여하지 못했어요. 잠시 후 다시 시도해 주세요.");
      setJoining(false);
    }
  }, [code, router]);

  useEffect(() => {
    // 개발 모드(StrictMode)에서 effect가 두 번 실행돼도 한 번만 참여하도록
    if (autoJoin && !started.current) {
      started.current = true;
      void join();
    }
  }, [autoJoin, join]);

  return (
    <>
      {error ? (
        <p role="alert" className="mb-3 rounded-md bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      ) : null}
      <Button size="lg" className="w-full" onClick={join} disabled={joining}>
        {joining ? <Spinner /> : null}
        {joining ? "참여하는 중…" : "참여하기"}
      </Button>
    </>
  );
}
