import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { formatDateRange } from "@/lib/format";
import { getInvite } from "./data";

// 카카오톡·SNS 미리보기 권장 크기 (1.91:1)
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "김총무 여행 초대";

// 디자인 토큰(globals.css)과 같은 색. 이미지 안에서는 CSS 변수를 못 써서 값을 직접 적는다.
const colors = { bg: "#e8edfb", primary: "#001850", text: "#0f172a", muted: "#475569" }; // navy-100, navy-900(로고), gray-900, gray-600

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

/** 캐릭터 그림(public/icons/character-360.png)을 이미지 안에 넣을 수 있는 data 주소로 */
async function loadCharacter(): Promise<string | null> {
  try {
    const png = await readFile(join(process.cwd(), "public/icons/character-360.png"));
    return `data:image/png;base64,${png.toString("base64")}`;
  } catch {
    return null;
  }
}

/**
 * 한글 폰트를 필요한 글자만 받아온다. (Google Fonts의 text= 옵션)
 * 실패해도 이미지는 만들어지도록 null을 돌려준다(그 경우 한글이 네모로 보일 수 있음).
 */
async function loadKoreanFont(text: string): Promise<ArrayBuffer | null> {
  try {
    const unique = Array.from(new Set(text)).join("");
    const cssUrl = `https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@700&text=${encodeURIComponent(unique)}`;
    const css = await (await fetch(cssUrl)).text();
    // 브라우저가 아닌 곳에서 요청하면 truetype(ttf) 주소를 준다. 이미지 생성기는 ttf를 읽을 수 있다.
    const fontUrl = css.match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1];
    if (!fontUrl) return null;
    const res = await fetch(fontUrl);
    return res.ok ? await res.arrayBuffer() : null;
  } catch {
    return null;
  }
}
