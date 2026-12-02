import type { Browser, BrowserContext, Page } from "@playwright/test";

/** 매번 다른 이름 (테스트끼리 데이터가 섞이지 않게). 테스트 로그인은 한글·영문·숫자 20자까지 */
export const uniqueName = (prefix: string) => `${prefix}${Date.now().toString(36).slice(-6)}`;

export type User = { name: string; context: BrowserContext; page: Page };

/** 새 브라우저(쿠키가 따로)를 열고 테스트 전용 로그인으로 들어간다 */
export async function signIn(browser: Browser, prefix: string): Promise<User> {
  const name = uniqueName(prefix);
  const context = await browser.newContext();
  const page = await context.newPage();
  const res = await page.request.post(`/api/auth/test-login?name=${encodeURIComponent(name)}`);
  if (!res.ok()) throw new Error(`테스트 로그인 실패: ${res.status()} (API를 TEST_LOGIN=true로 켰나요?)`);
  return { name, context, page };
}

/** 화면을 거치지 않고 API로 여행을 만든다 (준비 단계를 짧게) */
export async function createTripByApi(user: User, body: Record<string, unknown>) {
  const res = await user.page.request.post("/api/trips", { data: body });
  if (!res.ok()) throw new Error(`여행 만들기 실패: ${res.status()}`);
  return (await res.json()) as { id: number; inviteCode: string };
}

/** 친구를 초대 코드로 참여시킨다 */
export async function joinByApi(user: User, inviteCode: string) {
  const res = await user.page.request.post(`/api/invites/${inviteCode}/join`);
  if (!res.ok()) throw new Error(`참여 실패: ${res.status()}`);
}

/** 오늘(휴대폰 현지 날짜) 기준 며칠 뒤의 "2026-12-02". toISOString()은 세계 표준시라 한국 아침에 하루 어긋난다 */
export function isoDay(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
