import { toast } from "sonner";

type ShareInput = {
  title: string;
  text?: string;
  url?: string;
  /** 공유 시트가 없을 때 복사할 내용 (기본: 글과 주소) */
  copyText?: string;
  /** 복사했을 때 토스트 문구 (기본: "복사했어요") */
  copiedMessage?: string;
};

/**
 * 휴대폰은 공유 시트(카카오톡 등을 바로 고를 수 있다),
 * 공유 시트가 없는 PC 브라우저는 클립보드에 복사하고 토스트로 알린다.
 */
export async function shareOrCopy({ title, text, url, copyText, copiedMessage = "복사했어요" }: ShareInput) {
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url });
    } catch {
      // 사용자가 공유 시트를 닫아도 오류가 나므로 조용히 끝낸다
    }
    return;
  }
  try {
    await navigator.clipboard.writeText(copyText ?? [text, url].filter(Boolean).join("\n"));
    toast.success(copiedMessage, { description: "카톡방에 붙여넣어 주세요." });
  } catch {
    toast.error("복사하지 못했어요", url ? { description: url } : undefined);
  }
}
