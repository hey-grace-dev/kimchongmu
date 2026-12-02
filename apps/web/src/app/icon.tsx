import { ImageResponse } from "next/og";

/**
 * 앱 아이콘 (홈 화면에 추가했을 때, 브라우저 탭).
 * 민트 바탕에 흰 여행 가방. 글자 없이 도형만 써서 폰트를 불러올 필요가 없다.
 * maskable: 안드로이드가 동그랗게·둥근 네모로 잘라도 가방이 잘리지 않게 가운데 80% 안에만 그린 버전.
 */
export function generateImageMetadata() {
  return [
    { id: "192", size: { width: 192, height: 192 }, contentType: "image/png" },
    { id: "512", size: { width: 512, height: 512 }, contentType: "image/png" },
    { id: "maskable", size: { width: 512, height: 512 }, contentType: "image/png" },
  ];
}

export default async function Icon({ id }: { id: Promise<string> }) {
  const which = await id;
  const px = which === "192" ? 192 : 512;
  return new ImageResponse(<Suitcase px={px} scale={which === "maskable" ? 0.62 : 0.78} rounded={which !== "maskable"} />, {
    width: px,
    height: px,
  });
}

export function Suitcase({ px, scale, rounded }: { px: number; scale: number; rounded: boolean }) {
  const s = px * scale; // 가방이 차지하는 크기
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#059669",
        borderRadius: rounded ? px * 0.22 : 0,
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
        {/* 손잡이 */}
        <div
          style={{
            width: s * 0.34,
            height: s * 0.16,
            border: `${s * 0.07}px solid white`,
            borderBottom: "none",
            borderRadius: `${s * 0.08}px ${s * 0.08}px 0 0`,
          }}
        />
        {/* 몸통 + 가운데 띠 */}
        <div
          style={{
            width: s * 0.78,
            height: s * 0.56,
            background: "white",
            borderRadius: s * 0.1,
            display: "flex",
            justifyContent: "center",
          }}
        >
          <div style={{ width: s * 0.09, height: "100%", background: "#a7f3d0" }} />
        </div>
      </div>
    </div>
  );
}
