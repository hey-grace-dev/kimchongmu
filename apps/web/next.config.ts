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
      /**
       * 모든 화면에 붙이는 보안 헤더
       * - frame-ancestors 'none' / X-Frame-Options: 다른 사이트가 김총무를 투명한 틀(iframe)에 넣고
       *   버튼을 몰래 누르게 하는 공격(클릭재킹)을 막는다. 김총무는 다른 곳에 끼워 쓰지 않는다
       * - nosniff: 브라우저가 파일 종류를 멋대로 짐작해 스크립트로 실행하지 않게
       * - Referrer-Policy: 다른 사이트로 나갈 때 주소 전체(여행 id 등) 대신 도메인만 알려 준다
       * - Permissions-Policy: 쓰지 않는 카메라·마이크·결제는 끈다. 위치는 지도 "내 위치"에서 우리 사이트만 쓴다
       * (스크립트 출처까지 제한하는 엄격한 CSP는 지도·카카오·구글 사진 출처를 정리한 뒤 따로 넣는다)
       */
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), payment=(), geolocation=(self)" },
        ],
      },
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
