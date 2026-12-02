import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // 메타데이터(og:title, og:image)를 <head>에 바로 넣어 줄 봇 목록.
  // Next.js는 보통 메타데이터를 나중에 스트리밍하는데, 링크 미리보기 봇은 그걸 기다리지 않는다.
  // 기본 목록에 카카오톡 미리보기 봇이 없어서, 기본 목록(next/dist/shared/lib/router/utils/html-bots.js)을
  // 그대로 옮기고 끝에 kakaotalk-scrap|Kakao 를 더했다. (이 설정을 쓰면 기본 목록을 덮어쓴다)
  htmlLimitedBots:
    /[\w-]+-Google|Google-[\w-]+|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight|kakaotalk-scrap|Kakao/i,
  partialPrefetching: true,
  /**
   * /api/* 요청을 API 서버(Spring Boot)로 대신 전달한다(프록시).
   * 브라우저는 웹 주소 하나만 보게 되므로, 로그인 쿠키가 웹 주소의 "내 쿠키"가 되어 잘 붙는다.
   * (웹과 API 주소가 다르면 브라우저가 다른 사이트 쿠키로 보고 보내지 않는다)
   * API_ORIGIN: 로컬은 http://localhost:8080, 배포는 Render 주소
   */
  /**
   * 서비스 워커 파일(public/sw.js)은 브라우저가 오래 들고 있으면 새 배포가 늦게 적용된다.
   * 늘 새로 확인하게 하고, 같은 주소의 스크립트만 실행되게 막는다.
   */
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
  async rewrites() {
    const apiOrigin = process.env.API_ORIGIN ?? "http://localhost:8080";
    return [{ source: "/api/:path*", destination: `${apiOrigin}/api/:path*` }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
