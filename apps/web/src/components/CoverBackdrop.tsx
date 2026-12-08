import { cn } from "@/lib/utils";

/**
 * 남색 칸에 깔리는 여행 표지 사진. 사진이 없으면 아무것도 그리지 않아 기본 남색 그대로다.
 * 위에 검정을 반쯤 덮어 흰 글씨가 어떤 사진에서도 잘 보이게 한다 (남색을 덮으면 사진이 푸르게 바래 보여서 검정).
 * 부모는 relative + overflow-hidden, 내용은 relative로 사진 위에 올린다.
 */
export function CoverBackdrop({ url, className }: { url: string | null | undefined; className?: string }) {
  if (!url) return null;
  return (
    <span aria-hidden className={cn("pointer-events-none absolute inset-0", className)}>
      {/* 로그인 쿠키로 받는 사진이라 next/image(서버에서 줄이기) 대신 그냥 img */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="" className="size-full object-cover" />
      {/* 밝은 사진에서도 흰 글씨·요약 박스가 보이게 충분히 어둡게 (예전 45→30→65%는 밝은 사진에서 글씨가 묻혔다) */}
      <span className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/50 to-black/75" />
    </span>
  );
}
