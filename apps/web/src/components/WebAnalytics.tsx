"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";

/**
 * 방문 통계(Vercel Web Analytics). 쿠키를 쓰지 않고, 사람을 따라가지 않는다.
 * Vercel에 배포했을 때만 동작하고, 로컬 개발에서는 아무것도 보내지 않는다.
 *
 * 화면 주소에는 여행 번호·초대 코드가 들어가므로 보내기 전에 지운다.
 * 통계에는 "/trips/[id]/settlement"처럼 어떤 화면인지만 남는다.
 */
export function redactUrl(raw: string): string {
  const url = new URL(raw);
  url.pathname = url.pathname
    .replace(/^\/trips\/\d+/, "/trips/[id]")
    .replace(/^\/invite\/[^/]+/, "/invite/[code]");
  url.search = "";
  url.hash = "";
  return url.toString();
}

function beforeSend(event: BeforeSendEvent): BeforeSendEvent {
  return { ...event, url: redactUrl(event.url) };
}

export function WebAnalytics() {
  return <Analytics beforeSend={beforeSend} />;
}
