import { readFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * 링크 미리보기 이미지(og:image)를 만들 때 함께 쓰는 것들. 초대 링크와 첫 화면이 같이 쓴다.
 * 디자인 토큰(globals.css)과 같은 색. 이미지 안에서는 CSS 변수를 못 써서 값을 직접 적는다.
 */
export const OG_COLORS = { bg: "#e8edfb", primary: "#001850", text: "#0f172a", muted: "#475569" }; // navy-100, navy-900(로고), gray-900, gray-600

/** 캐릭터 그림(public/icons/character-360.png)을 이미지 안에 넣을 수 있는 data 주소로 */
export async function loadCharacter(): Promise<string | null> {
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
export async function loadKoreanFont(text: string): Promise<ArrayBuffer | null> {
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
