import { expect, test } from "@playwright/test";
import { createTripByApi, isoDay, signIn } from "./helpers";

/** 8×8 남색 PNG (표지 사진 올리기용) */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGNgYGD4z4AJMIkCAIUwAf+5ZtWgAAAAAElFTkSuQmCC",
  "base64",
);

/** 홈: 가장 빠른 여행 D-day가 위에, 여행마다 D-day. 끝난 여행은 "지난 여행"으로 */
test("홈 D-day와 지난 여행 기록", async ({ browser }) => {
  const me = await signIn(browser, "추억");
  const later = await createTripByApi(me, { title: "나중 여행", startDate: isoDay(30), endDate: isoDay(32) });
  await createTripByApi(me, { title: "곧 여행", startDate: isoDay(5), endDate: isoDay(6) });
  const past = await createTripByApi(me, { title: "지난 바다 여행", startDate: "2025-07-01", endDate: "2025-07-03" });
  const place = await (await me.page.request.post(`/api/trips/${past.id}/places`, { data: { name: "해변 카페", emoji: "🏖️" } })).json();
  await me.page.request.post(`/api/places/${place.id}/confirm`);
  await me.page.request.post(`/api/trips/${past.id}/itinerary`, { data: { dayDate: "2025-07-02", placeId: place.id } });
  const { page } = me;
  // 사용법 서랍은 미리 꺼 둔다
  await page.addInitScript(() => localStorage.setItem("kimchongmu:guide-hidden", "1"));

  await page.goto("/");
  await expect(page.getByRole("link", { name: "가장 빠른 여행까지 D-5, 곧 여행" })).toBeVisible();
  const list = page.getByRole("list").filter({ hasText: "곧 여행" });
  // 빠른 순, 지난 여행은 목록에 없다
  await expect(list.getByRole("link")).toHaveText([/곧 여행.*D-5/, /나중 여행.*D-30/]);
  await expect(list).not.toContainText("지난 바다 여행");

  await page.getByRole("link", { name: /지난 여행 1/ }).click();
  await expect(page).toHaveURL(/\/past$/);
  await expect(page.getByRole("heading", { name: "지난 여행", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "지난 바다 여행" })).toBeVisible();
  await expect(page.getByRole("list", { name: "다녀온 곳" })).toContainText("해변 카페");
  expect(later.id).toBeGreaterThan(0);

  await me.context.close();
});

/** 총무가 표지 사진을 넣으면 여행 첫 화면과 홈 카드에 깔리고, 기본 남색으로 되돌릴 수 있다 */
test("표지 사진 넣기·빼기", async ({ browser }) => {
  const me = await signIn(browser, "표지");
  const trip = await createTripByApi(me, { title: "표지 여행", startDate: isoDay(10), endDate: isoDay(11) });
  const { page } = me;
  await page.goto(`/trips/${trip.id}`);

  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "표지 사진 넣기" }).click();
  await (await chooser).setFiles({ name: "cover.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByRole("button", { name: "표지 사진 바꾸기" })).toBeVisible();
  await expect(page.locator("#trip-title").locator("..").locator("img[src*='/cover']")).toHaveCount(1);

  await page.addInitScript(() => localStorage.setItem("kimchongmu:guide-hidden", "1"));
  await page.goto("/");
  await expect(page.locator(`a[href="/trips/${trip.id}"] img[src*='/cover']`).first()).toBeVisible();

  await page.goto(`/trips/${trip.id}`);
  await page.getByRole("button", { name: "표지 사진 바꾸기" }).click();
  await page.getByRole("menuitem", { name: "기본 남색으로" }).click();
  await expect(page.getByRole("button", { name: "표지 사진 넣기" })).toBeVisible();

  await me.context.close();
});
