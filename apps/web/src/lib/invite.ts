import { shareOrCopy } from "@/lib/share";

/** 초대 링크 공유: 휴대폰은 공유 시트(카톡), PC는 링크만 복사 */
export function shareInvite(code: string, title: string) {
  const url = `${window.location.origin}/invite/${code}`;
  return shareOrCopy({ title: `${title} · 김총무`, text: `${title}에 초대해요!`, url, copyText: url, copiedMessage: "초대 링크를 복사했어요" });
}
