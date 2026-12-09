import { ImageResponse } from "next/og";
import { loadCharacter, loadKoreanFont, OG_COLORS as colors } from "@/lib/ogImage";

// 카카오톡·SNS 미리보기 권장 크기 (1.91:1)
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "김총무 — 단체 여행, 카톡 링크 하나로 정리";

const TITLE = "단체 여행,\n카톡 링크 하나로 정리";
const SUB = "투표 · 일정 · 예약 · 정산을 총무 한 명이 한눈에";

/**
 * 사이트 주소(첫 화면)를 카톡·슬랙에 붙였을 때 보이는 미리보기 이미지.
 * 초대 링크는 자기 이미지(invite/[code]/opengraph-image)를 따로 쓴다.
 */
export default async function Image() {
  const [font, character] = await Promise.all([loadKoreanFont(`김총무${TITLE}${SUB}`), loadCharacter()]);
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
        <div style={{ display: "flex", fontSize: 40, fontWeight: 700, color: colors.primary }}>김총무</div>
        {character ? (
          // eslint-disable-next-line jsx-a11y/alt-text
          <img src={character} width={340} height={297} style={{ position: "absolute", bottom: 64, right: 72 }} />
        ) : null}
        <div style={{ display: "flex", flexDirection: "column", gap: 24, maxWidth: 700 }}>
          {TITLE.split("\n").map((line) => (
            <div key={line} style={{ display: "flex", fontSize: 72, fontWeight: 700, lineHeight: 1.15 }}>
              {line}
            </div>
          ))}
        </div>
        <div style={{ display: "flex", fontSize: 32, color: colors.muted }}>{SUB}</div>
      </div>
    ),
    { ...size, fonts: font ? [{ name: "NotoSansKR", data: font, weight: 700, style: "normal" }] : undefined },
  );
}
