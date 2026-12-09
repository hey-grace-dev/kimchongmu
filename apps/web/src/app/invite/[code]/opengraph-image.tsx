import { ImageResponse } from "next/og";
import { formatDateRange } from "@/lib/format";
import { getInvite } from "./data";
import { loadCharacter, loadKoreanFont, OG_COLORS as colors } from "@/lib/ogImage";

// 카카오톡·SNS 미리보기 권장 크기 (1.91:1)
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "김총무 여행 초대";


/**
 * 초대 링크(/invite/코드)를 카톡에 올리면 보이는 미리보기 이미지.
 * Next.js가 이 파일을 보고 페이지의 og:image 태그를 자동으로 넣어 준다.
 */
export default async function Image({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const invite = await getInvite(code);

  const title = invite?.title ?? "김총무";
  const dates = invite ? formatDateRange(invite.startDate, invite.endDate) : null;
  const line2 = invite ? [invite.city, dates].filter(Boolean).join(" · ") : "단체 여행, 링크 하나로 정리";
  const line3 = invite ? `${invite.organizerNickname}님이 초대했어요 · ${invite.memberCount}명 참여 중` : "";

  const [font, character] = await Promise.all([loadKoreanFont(`김총무${title}${line2}${line3}`), loadCharacter()]);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 80px",
          background: colors.bg,
          fontFamily: font ? "NotoSansKR" : undefined,
          color: colors.text,
        }}
      >
        <div style={{ display: "flex", fontSize: 36, fontWeight: 700, color: colors.primary }}>김총무</div>
        {/* 오른쪽 위에 김총무 캐릭터 (파일을 못 읽으면 글자만) */}
        {character ? (
          // eslint-disable-next-line jsx-a11y/alt-text
          <img src={character} width={300} height={262} style={{ position: "absolute", top: 56, right: 72 }} />
        ) : null}
        <div style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: 760 }}>
          <div style={{ display: "flex", fontSize: 76, fontWeight: 700, lineHeight: 1.2 }}>{title}</div>
          {line2 ? <div style={{ display: "flex", fontSize: 40, color: colors.muted }}>{line2}</div> : null}
        </div>
        <div style={{ display: "flex", fontSize: 32, color: colors.muted }}>{line3}</div>
      </div>
    ),
    {
      ...size,
      fonts: font ? [{ name: "NotoSansKR", data: font, weight: 700, style: "normal" }] : undefined,
    },
  );
}
