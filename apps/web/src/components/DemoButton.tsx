"use client";

import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { EyeIcon } from "lucide-react";
import { toast } from "sonner";
import { ApiError, startDemo } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

/**
 * 로그인 없이 둘러보기.
 * 누르면 서버가 나만의 데모 여행(오사카, 친구 3명)을 만들어 주고, 그 여행 화면으로 바로 간다.
 * 채용 담당자나 처음 온 총무가 카카오 로그인 없이 안을 볼 수 있게.
 */
export function DemoButton({ className }: { className?: string }) {
  const router = useRouter();
  const qc = useQueryClient();
  const demo = useMutation({
    mutationFn: startDemo,
    onSuccess: async ({ tripId }) => {
      // 이제 데모 사용자로 로그인됐으니 "누구인지"를 다시 묻는다
      await qc.invalidateQueries({ queryKey: ["me"] });
      router.push(`/trips/${tripId}`);
    },
    onError: (e) =>
      toast.error(
        e instanceof ApiError && e.status === 429
          ? "오늘은 둘러보기를 많이 써서 쉬고 있어요. 내일 다시 와 주세요"
          : "둘러보기를 준비하지 못했어요. 잠시 뒤 다시 눌러 주세요",
      ),
  });

  return (
    <Button
      variant="outline"
      size="lg"
      className={className}
      disabled={demo.isPending || demo.isSuccess}
      onClick={() => demo.mutate()}
    >
      {demo.isPending || demo.isSuccess ? <Spinner /> : <EyeIcon />}
      {demo.isPending || demo.isSuccess ? "예시 여행 준비 중…" : "로그인 없이 둘러보기"}
    </Button>
  );
}
