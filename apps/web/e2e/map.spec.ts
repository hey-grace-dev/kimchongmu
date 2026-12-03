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
 * 동선 지도: 그날 일정이 번호 순서대로 보이고, 구글 지도 길찾기 링크가 있고,
 * 지그재그로 짠 순서에는 "더 짧은 순서"를 제안해 누르면 그 순서로 바뀐다.
 */
test("동선 지도 - 순서·거리·길찾기, 더 짧은 순서로 바꾸기", async ({ browser }) => {
  const me = await signIn(browser, "동선");
  const day = isoDay(0);
  const trip = await createTripByApi(me, { title: "동선 여행", startDate: day, endDate: isoDay(1), lat: 22.29, lng: 114.17 });

  // 숙소 → 먼 곳 → 숙소 옆 → 먼 곳 옆 (지그재그). 숙소 → 숙소 옆 → 먼 곳 옆 → 먼 곳이 훨씬 짧다
  await scheduledPlace(me, trip.id, "숙소", 22.2950, 114.1700, day);
  await scheduledPlace(me, trip.id, "피크", 22.2710, 114.1500, day);
  await scheduledPlace(me, trip.id, "딤섬집", 22.2960, 114.1720, day);
  await scheduledPlace(me, trip.id, "트램역", 22.2730, 114.1520, day);

  const { page } = me;
  await page.goto(`/trips/${trip.id}/itinerary`);
  await page.getByRole("tab", { name: "지도", exact: true }).click();

  const route = page.getByRole("list", { name: "동선" });
  await expect(route).toBeVisible();
  await expect(route.getByRole("listitem").filter({ hasText: /km · / }).first()).toBeVisible();
  await expect(page.getByRole("region", { name: "일정 지도" })).toBeVisible();

  const directions = page.getByRole("link", { name: /구글 지도로 길찾기/ });
  await expect(directions).toHaveAttribute("href", /google\.com\/maps\/dir\/\?api=1&origin=22\.295/);
  await expect(directions).toHaveAttribute("href", /waypoints=/);

  // 더 짧은 순서 제안 → 바꾸기 → 목록 순서가 바뀌고 제안은 사라진다
  const suggestion = page.getByRole("region", { name: "더 짧은 순서 제안" });
  await expect(suggestion).toContainText("숙소 → 딤섬집 → 트램역 → 피크");
  await suggestion.getByRole("button", { name: "이 순서로 바꾸기" }).click();
  await expect(suggestion).toHaveCount(0);
  const names = route.locator("li span.truncate");
  await expect(names).toHaveText(["숙소", "딤섬집", "트램역", "피크"]);

  // 전체 보기: 날짜별 장소 목록 → 누르면 그날 동선으로 돌아온다
  await page.getByRole("tab", { name: "전체" }).click();
  const allDays = page.getByRole("list", { name: "날짜별 장소" });
  await expect(allDays).toContainText("1일차");
  await expect(allDays).toContainText("1. 숙소");
  await allDays.getByRole("button").first().click();
  await expect(route).toBeVisible();

  // 목록에서도 같은 순서 + 날짜 칸의 "동선" 버튼
  await page.getByRole("tab", { name: "목록" }).click();
  await expect(page.getByRole("button", { name: "1일차 동선 지도" })).toBeVisible();

  await me.context.close();
});

/** 지도에서 찾기 화면이 열리고, 후보 올리기 서랍에서 들어갈 수 있다 (CI에는 Google 키가 없어 검색 칸 대신 안내가 보인다) */
test("지도에서 찾기 화면", async ({ browser }) => {
  const me = await signIn(browser, "지도");
  const trip = await createTripByApi(me, { title: "지도 여행", lat: 22.29, lng: 114.17 });
  const { page } = me;

  await page.goto(`/trips/${trip.id}`);
  await page.getByRole("button", { name: "후보 올리기" }).click();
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
