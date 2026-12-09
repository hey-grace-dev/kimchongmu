import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import { DemoBanner } from "@/components/DemoBanner";
import { ErrorReporting } from "@/components/ErrorReporting";
import { OfflineSupport } from "@/components/OfflineSupport";
import { Providers } from "./providers";
import { WebAnalytics } from "@/components/WebAnalytics";

export const metadata: Metadata = {
  // og:image 같은 주소를 "https://도메인/..." 전체 주소로 만들 때 쓰는 기준 주소.
  // 카톡 미리보기 봇은 전체 주소만 읽을 수 있다. 배포하면 NEXT_PUBLIC_SITE_URL에 실제 도메인을 넣는다.
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: {
    default: "김총무 — 단체 여행, 링크 하나로 정리",
    template: "%s · 김총무",
  },
  description:
    "카톡 링크 하나로 친구들과 여행 장소를 투표하고, 예약·할 일·정산을 총무 한 명이 한눈에 챙기는 여행 웹앱",
  applicationName: "김총무",
  openGraph: {
    title: "김총무",
    description: "단체 여행 총무를 위한 결정·예약·정산 도구",
    locale: "ko_KR",
    type: "website",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // 다크 모드는 쓰지 않아서 주소창 색도 늘 흰색
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <Providers>
          {/* 연결이 돌아오면 저장해 둔 지출을 보내려고 Providers 안에 둔다 */}
          <OfflineSupport />
          {/* 로그인 없이 둘러보는 중이면 맨 위에 안내 띠 */}
          <ErrorReporting />
          <DemoBanner />
          {children}
        </Providers>
        {/* toast.success("...") 같은 알림이 뜨는 자리. 모바일에서 엄지가 닿는 아래쪽 가운데 */}
        <Toaster position="bottom-center" />
        {/* 방문 통계 (쿠키 없음, 여행 번호는 지우고 보냄) */}
        <WebAnalytics />
      </body>
    </html>
  );
}
