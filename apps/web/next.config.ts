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
