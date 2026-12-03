import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "김총무",
    short_name: "김총무",
    description: "단체 여행 총무를 위한 결정·예약·정산 도구",
    lang: "ko",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#001850",
    // 홈 화면에 추가할 때 쓰는 아이콘: 연한 남색 바탕 + 김총무 캐릭터 (public/icons)
    // maskable: 안드로이드가 동그랗게 잘라도 캐릭터가 안 잘리게 가운데에 작게 그린 버전
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
