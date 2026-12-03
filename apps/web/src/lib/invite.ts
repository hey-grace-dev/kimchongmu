import { toast } from "sonner";

/**
 * 초대 링크 공유.
 * - 휴대폰: navigator.share로 공유 시트를 띄우면 카카오톡을 바로 고를 수 있다.
 * - 공유 시트가 없는 PC 브라우저: 링크를 클립보드에 복사하고 토스트로 알려준다.
 */
export async function shareInvite(code: string, title: string) {
  const url = `${window.location.origin}/invite/${code}`;
  if (navigator.share) {
    try {
      await navigator.share({ title: `${title} · 김총무`, text: `${title}에 초대해요!`, url });
    } catch {
      // 사용자가 공유 시트를 닫아도 오류가 나므로 조용히 끝낸다
    }
    return;
  }
  try {
    await navigator.clipboard.writeText(url);
    toast.success("초대 링크를 복사했어요", { description: "카톡방에 붙여넣어 주세요." });
  } catch {
    toast.error("복사하지 못했어요", { description: url });
  }
}
