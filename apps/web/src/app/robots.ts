import type { MetadataRoute } from "next";

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

/**
 * 검색 로봇 안내. 소개(첫 화면)와 개인정보 처리방침만 검색에 나오게 하고,
 * 여행·초대·API 주소는 막는다 (로그인해야 보이는 화면이고, 초대 코드가 검색에 남으면 안 된다).
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    sitemap: `${SITE}/sitemap.xml`,
  };
}
