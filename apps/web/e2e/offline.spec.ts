import { expect, test } from "@playwright/test";
import { createTripByApi, isoDay, signIn } from "./helpers";

/** 여행을 한 번 열면 휴대폰에 저장되고, 인터넷이 끊겨도 당일 모드가 열린다 (해외 로밍 대비) */
test("여행을 한 번 연 뒤 오프라인에서도 당일 모드가 열린다", async ({ browser }) => {
  const me = await signIn(browser, "총무");
  const trip = await createTripByApi(me, { title: "오프라인 여행", startDate: isoDay(0), endDate: isoDay(2) });
  const add = await me.page.request.post(`/api/trips/${trip.id}/itinerary`, { data: { title: "딤섬 아침", dayDate: isoDay(0) } });
  expect(add.ok()).toBeTruthy();

  // 연결된 상태에서 여행 첫 화면을 열면 뒤에서 다섯 탭이 저장된다
  await me.page.goto(`/trips/${trip.id}`);
  await me.page.evaluate(async () => {
    await navigator.serviceWorker.ready; // 서비스 워커가 켜질 때까지
  });
  await expect
    .poll(() => me.page.evaluate((id) => localStorage.getItem(`kc-offline-${id}`), trip.id), { timeout: 20_000 })
    .not.toBeNull();

  // 인터넷 끊기 → 한 번도 직접 열지 않은 당일 모드 열기
  await me.context.setOffline(true);
  await me.page.goto(`/trips/${trip.id}/today`);
  await expect(me.page.getByText("딤섬 아침")).toBeVisible();
  await expect(me.page.getByRole("status")).toContainText("인터넷 연결이 없어요");

  await me.context.setOffline(false);
  await me.context.close();
});
