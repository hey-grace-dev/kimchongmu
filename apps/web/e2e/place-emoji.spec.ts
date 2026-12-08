import { expect, test } from "@playwright/test";
import { createTripByApi, signIn } from "./helpers";

/** 사진이 없는 후보는 고른 이모지로 보이고, "…" 메뉴에서 바꿀 수 있다 */
test("후보 이모지 고르기·바꾸기", async ({ browser }) => {
  const me = await signIn(browser, "이모지");
  const trip = await createTripByApi(me, { title: "이모지 여행" });
  const { page } = me;
  await page.goto(`/trips/${trip.id}`);

  // 올릴 때 고르기
  await page.getByRole("button", { name: "후보 추가" }).click();
  const drawer = page.getByRole("dialog");
  await drawer.getByRole("group", { name: "후보 이모지" }).getByRole("button", { name: "🍜" }).click();
  await drawer.getByLabel("이름").fill("이치란 라멘");
  await drawer.getByRole("button", { name: "후보로 올리기" }).click();
  await expect(drawer).toBeHidden();
  const card = page.getByRole("article").filter({ hasText: "이치란 라멘" });
  await expect(card.getByText("🍜")).toBeVisible();

  // 메뉴에서 바꾸기
  await card.getByRole("button", { name: "이치란 라멘 메뉴" }).click();
  await page.getByRole("menuitem", { name: "이모지 바꾸기" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "🍣" }).click();
  await expect(card.getByText("🍣")).toBeVisible();

  // 화면은 먼저 바뀌고(낙관적 업데이트) 저장은 뒤따른다
  await expect
    .poll(async () => (await (await page.request.get(`/api/trips/${trip.id}/places`)).json())[0].emoji)
    .toBe("🍣");

  await me.context.close();
});
