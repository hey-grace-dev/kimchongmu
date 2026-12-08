import { expect, test } from "@playwright/test";
import { createTripByApi, isoDay, signIn, type User } from "./helpers";

/** 위치가 있는 장소를 올리고 확정한 뒤 그날 일정에 넣는다 (화면을 거치지 않고 API로) */
async function scheduledPlace(user: User, tripId: number, name: string, lat: number, lng: number, day: string) {
  const place = await (await user.page.request.post(`/api/trips/${tripId}/places`, { data: { name, lat, lng } })).json();
  await user.page.request.post(`/api/places/${place.id}/confirm`);
  const res = await user.page.request.post(`/api/trips/${tripId}/itinerary`, { data: { placeId: place.id, dayDate: day } });
  if (!res.ok()) throw new Error(`일정 넣기 실패: ${res.status()}`);
}

/**
 * 일정 화면(위 지도 + 아래 시트): 1일차 일정이 번호 순서대로 거리·도보 시간과 함께 보이고, 구글 지도 길찾기 링크가 있고,
 * 지그재그로 짠 순서는 "최단 거리" 서랍(처음·끝은 그대로)에서 바꾸면 사이 순서가 바뀐다.
 */
test("동선 지도 - 순서·거리·길찾기, 최소 거리로 재배치", async ({ browser }) => {
  const me = await signIn(browser, "동선");
  const day = isoDay(0);
  const trip = await createTripByApi(me, { title: "동선 여행", startDate: day, endDate: isoDay(1), lat: 22.29, lng: 114.17 });

  // 숙소 → 먼 곳 → 숙소 옆 → 먼 곳 옆 (지그재그). 처음(숙소)·끝(트램역)을 두면 숙소 → 딤섬집 → 피크 → 트램역이 가장 짧다
  await scheduledPlace(me, trip.id, "숙소", 22.2950, 114.1700, day);
  await scheduledPlace(me, trip.id, "피크", 22.2710, 114.1500, day);
  await scheduledPlace(me, trip.id, "딤섬집", 22.2960, 114.1720, day);
  await scheduledPlace(me, trip.id, "트램역", 22.2730, 114.1520, day);

  const { page } = me;
  await page.goto(`/trips/${trip.id}/itinerary`);
  // 처음에는 여행 중이면 오늘(= 1일차)이 골라져 있다
  await expect(page.getByRole("tab", { name: /^1일차/ })).toHaveAttribute("aria-selected", "true");

  const route = page.getByRole("list", { name: "동선" });
  await expect(route).toBeVisible();
  await expect(route.getByRole("listitem").filter({ hasText: /km · / }).first()).toBeVisible();
  await expect(page.getByRole("region", { name: "일정 지도" })).toBeVisible();

  const directions = page.getByRole("link", { name: /구글 지도로 길찾기/ });
  await expect(directions).toHaveAttribute("href", /google\.com\/maps\/dir\/\?api=1&origin=22\.295/);
  await expect(directions).toHaveAttribute("href", /waypoints=/);

  // 날짜 제목 옆 "최단 거리" → 서랍에서 바꾸기 → 목록 순서가 바뀌고 "가장 짧은 순서"라고 알려 준다
  await page.getByRole("button", { name: "최단 거리" }).click();
  const reorder = page.getByRole("region", { name: "최소 거리 재배치" });
  await expect(reorder).toContainText("숙소 → 딤섬집 → 피크 → 트램역");
  await reorder.getByRole("button", { name: "이 순서로 바꾸기" }).click();
  await expect(reorder).toContainText("가장 짧은 순서예요");
  // 서랍을 닫으면 목록이 새 순서로
  await page.keyboard.press("Escape");
  await expect(reorder).toHaveCount(0);
  const names = route.locator("li span.truncate.font-semibold");
  await expect(names).toHaveText(["숙소", "딤섬집", "피크", "트램역"]);

  // 일정 카드를 왼쪽으로 밀면 "지금 위치에서 여기까지" 구글 지도 길찾기 버튼이 나온다
  const card = route.getByRole("listitem").filter({ hasText: "피크" }).first();
  const box = (await card.boundingBox())!;
  const y = box.y + 30;
  await page.mouse.move(box.x + box.width - 20, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 90, y, { steps: 5 });
  await page.mouse.move(box.x + box.width - 170, y, { steps: 5 });
  await page.mouse.up();
  const toHere = page.getByRole("link", { name: "지금 위치에서 피크까지 길찾기" });
  await expect(toHere).toHaveAttribute("href", /google\.com\/maps\/dir\/\?api=1&destination=22\.271/);
  await expect(page.getByRole("link", { name: "지금 위치에서 첫 장소까지" })).toHaveCount(0);

  // 전체 보기: 날짜 줄 목록 → 날짜 칸의 "동선"을 누르면 그날로 돌아온다
  await page.getByRole("tab", { name: "전체" }).click();
  await expect(route).toHaveCount(0);
  await page.getByRole("button", { name: "1일차 동선 지도" }).click();
  await expect(page.getByRole("tab", { name: /^1일차/ })).toHaveAttribute("aria-selected", "true");
  await expect(route).toBeVisible();

  await me.context.close();
});

/** 직접 적은 일정에 지도 위치: 서랍에 위치가 보이고(가로로 넘치지 않게), 동선 번호가 붙고, 뺄 수 있다 */
test("직접 적은 일정의 지도 위치", async ({ browser }) => {
  const me = await signIn(browser, "위치");
  const day = isoDay(0);
  const trip = await createTripByApi(me, { title: "위치 여행", startDate: day, endDate: isoDay(1), lat: 22.29, lng: 114.17 });
  await scheduledPlace(me, trip.id, "딤섬집", 22.296, 114.172, day);
  const item = await (await me.page.request.post(`/api/trips/${trip.id}/itinerary`, { data: { title: "호텔 체크인", dayDate: day } })).json();
  await me.page.request.put(`/api/itinerary/${item.id}/location`, {
    data: { version: item.version, lat: 22.2955, lng: 114.1705, address: "침사추이 호텔 · 홍콩 1번지" },
  });
  const { page } = me;
  await page.goto(`/trips/${trip.id}/itinerary`);

  // 위치를 붙인 일정도 동선 거리가 나온다 (딤섬집 → 호텔)
  const route = page.getByRole("list", { name: "동선" });
  await expect(route.getByText(/걸어서 약/)).toBeVisible();
  await route.getByText("호텔 체크인", { exact: true }).click();
  const drawer = page.getByRole("dialog");
  await expect(drawer).toContainText("침사추이 호텔 · 홍콩 1번지");
  await expect(drawer.getByRole("link", { name: "지도에서 위치 다시 찾기" })).toHaveAttribute("href", `/trips/${trip.id}/itinerary/find?item=${item.id}`);
  // 휴대폰 폭에서 가로로 넘치지 않는다
  const overflow = await drawer.locator("form").evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  await drawer.getByRole("button", { name: "지도 위치 빼기" }).click();
  await expect(drawer.getByRole("link", { name: "지도에서 주소 찾기" })).toBeVisible();
  await expect(route.getByText(/걸어서 약/)).toHaveCount(0);

  await me.context.close();
});

/** 지도에서 찾기 화면이 열리고, 후보 올리기 서랍에서 들어갈 수 있다 (CI에는 Google 키가 없어 검색 칸 대신 안내가 보인다) */
test("지도에서 찾기 화면", async ({ browser }) => {
  const me = await signIn(browser, "지도");
  const trip = await createTripByApi(me, { title: "지도 여행", lat: 22.29, lng: 114.17 });
  const { page } = me;

  await page.goto(`/trips/${trip.id}`);
  await page.getByRole("button", { name: "후보 추가" }).click();
  await page.getByRole("link", { name: "지도에서 찾기" }).click();
  await expect(page).toHaveURL(new RegExp(`/trips/${trip.id}/explore$`));
  await expect(page.getByRole("heading", { name: "지도에서 찾기" })).toBeVisible();
  await expect(page.getByRole("region", { name: "장소 찾는 지도" })).toBeVisible();

  await me.context.close();
});

/** 일정 추가 서랍의 "지도에서 장소 찾기" → 그날 일정에 넣는 모드로 지도 화면이 열린다 */
test("일정 추가 - 지도에서 장소 찾기", async ({ browser }) => {
  const me = await signIn(browser, "일정지도");
  const day = isoDay(0);
  const trip = await createTripByApi(me, { title: "일정 지도 여행", startDate: day, endDate: isoDay(1), lat: 22.29, lng: 114.17 });
  const { page } = me;

  await page.goto(`/trips/${trip.id}/itinerary`);
  await page.getByRole("button", { name: "1일차에 일정 추가" }).click();
  await page.getByRole("link", { name: "지도에서 장소 찾기" }).click();
  await expect(page).toHaveURL(new RegExp(`/trips/${trip.id}/itinerary/find\\?day=${day}$`));
  await expect(page.getByRole("heading", { name: /^1일차 .+에 넣을 곳$/ })).toBeVisible();
  await expect(page.getByRole("region", { name: "장소 찾는 지도" })).toBeVisible();
  await page.getByRole("link", { name: "일정" }).first().click();
  await expect(page).toHaveURL(new RegExp(`/trips/${trip.id}/itinerary$`));

  await me.context.close();
});
