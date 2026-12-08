import { expect, test, type Locator } from "@playwright/test";
import { createTripByApi, signIn } from "./helpers";

/** 휴대폰 손가락으로 가로로 미는 것을 흉내 낸다 (react-swipeable은 touch 이벤트를 듣는다) */
async function swipeLeft(target: Locator, distance = 160) {
  await target.evaluate(async (el, dx) => {
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + Math.min(20, r.height / 2);
    const touch = (cx: number) => new Touch({ identifier: 1, target: el, clientX: cx, clientY: y, pageX: cx, pageY: y });
    const fire = (type: string, cx: number, active: boolean) =>
      el.dispatchEvent(new TouchEvent(type, { touches: active ? [touch(cx)] : [], changedTouches: [touch(cx)], bubbles: true, cancelable: true }));
    fire("touchstart", x, true);
    for (let i = 1; i <= 6; i++) {
      fire("touchmove", x - (dx * i) / 6, true);
      await new Promise((res) => setTimeout(res, 16));
    }
    fire("touchend", x - dx, false);
  }, distance);
}

/** 후보가 5곳 이상이면 3곳씩 묶어 넘겨 보고, 목록 밑의 "후보 추가"로 서랍이 열린다 */
test("후보 5곳부터 점·화살표로 넘겨 보기, 장 안 카드 밀기", async ({ browser }) => {
  const me = await signIn(browser, "슬라이드");
  const trip = await createTripByApi(me, { title: "슬라이드 여행" });
  for (const name of ["가", "나", "다", "라", "마", "바"]) {
    await me.page.request.post(`/api/trips/${trip.id}/places`, { data: { name: `후보${name}` } });
  }
  const { page } = me;
  await page.goto(`/trips/${trip.id}`);

  const pages = page.getByRole("region", { name: "투표 중인 후보" });
  await expect(pages).toBeVisible();
  // "아직 투표 안 한 후보" 알림을 누르면 확정이 아니라 투표 목록으로 간다
  await page.getByRole("link", { name: /아직 투표 안 한 후보/ }).click();
  await expect(page).toHaveURL(/#vote$/);
  await expect(page.getByRole("heading", { name: "투표", exact: true })).toBeInViewport();
  const second = page.getByRole("button", { name: "2장 보기" });
  await expect(page.getByRole("button", { name: /장 보기$/ })).toHaveCount(2);
  await second.click();
  await expect(second).toHaveAttribute("aria-current", "true");
  // 화살표로도 넘긴다
  await page.getByRole("button", { name: "이전 장" }).click();
  await expect(page.getByRole("button", { name: "1장 보기" })).toHaveAttribute("aria-current", "true");
  await page.getByRole("button", { name: "다음 장" }).click();
  await expect(second).toHaveAttribute("aria-current", "true");
  await page.getByRole("button", { name: "이전 장" }).click();

  // 장 안의 카드도 왼쪽으로 밀면 버튼이 나온다 (장은 손짓으로 넘어가지 않는다)
  const card = pages.getByText("후보가", { exact: true });
  const box = (await card.boundingBox())!;
  await page.mouse.move(box.x + 200, box.y + 5);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + 5, { steps: 5 });
  await page.mouse.move(box.x + 20, box.y + 5, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByRole("button", { name: "후보가 지우기" })).toBeVisible();
  await expect(page.getByRole("button", { name: "1장 보기" })).toHaveAttribute("aria-current", "true");

  await page.getByRole("button", { name: "후보 추가" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();

  await me.context.close();
});

/** 탭이 있는 화면에서 내용을 왼쪽으로 밀면 다음 탭으로 넘어간다 */
test("예약·할 일 - 밀어서 준비물 탭으로", async ({ browser }) => {
  const me = await signIn(browser, "탭밀기");
  const trip = await createTripByApi(me, { title: "탭 밀기 여행" });
  const { page } = me;
  await page.goto(`/trips/${trip.id}/bookings`);

  await expect(page.getByRole("tab", { name: "예약·할 일" })).toHaveAttribute("aria-selected", "true");
  await swipeLeft(page.getByRole("heading", { name: "예약·할 일" }));
  await expect(page.getByRole("tab", { name: "준비물" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: "준비물", exact: true })).toBeVisible();

  await me.context.close();
});

/** 아래 탭 화면은 밀어도 넘어가지 않는다 (아래 탭 메뉴를 눌러야 옮긴다). 화면 안의 탭은 끝에서 멈춘다 */
test("아래 탭 화면은 밀어도 그대로", async ({ browser }) => {
  const me = await signIn(browser, "화면고정");
  const trip = await createTripByApi(me, { title: "화면 고정 여행" });
  const { page } = me;

  await page.goto(`/trips/${trip.id}`);
  await swipeLeft(page.getByRole("heading", { name: "화면 고정 여행" }));
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(new RegExp(`/trips/${trip.id}$`));

  await page.goto(`/trips/${trip.id}/bookings`);
  await swipeLeft(page.getByRole("heading", { name: "예약·할 일" }));
  await expect(page.getByRole("tab", { name: "준비물" })).toHaveAttribute("aria-selected", "true");
  await swipeLeft(page.getByRole("heading", { name: "준비물", exact: true }));
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(new RegExp(`/trips/${trip.id}/bookings$`));

  // 아래 탭 메뉴를 누르면 옮긴다
  await page.getByRole("navigation", { name: "여행 메뉴" }).getByRole("link", { name: "정산" }).click();
  await expect(page).toHaveURL(new RegExp(`/trips/${trip.id}/settlement$`));

  await me.context.close();
});
