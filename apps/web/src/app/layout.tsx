import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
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
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0f172a" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
