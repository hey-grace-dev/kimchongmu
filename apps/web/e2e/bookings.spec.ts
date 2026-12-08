import { expect, test } from "@playwright/test";
import { createTripByApi, isoDay, joinByApi, signIn } from "./helpers";

/** 총무가 친구에게 할 일을 맡기면 친구에게 "내가 담당"으로 보이고, 공용 준비물은 서로 실시간으로 보인다 */
test("할 일 맡기기 → 담당자가 완료, 공용 준비물 실시간 공유", async ({ browser }) => {
  const organizer = await signIn(browser, "총무");
  const friend = await signIn(browser, "친구");
  const trip = await createTripByApi(organizer, { title: "할 일 테스트" });
  await joinByApi(friend, trip.inviteCode);

  // 총무: 할 일 추가, 담당은 친구
  await organizer.page.goto(`/trips/${trip.id}/bookings`);
  await organizer.page.getByRole("button", { name: "추가" }).first().click();
  await organizer.page.getByLabel("이름").fill("호텔 예약");
  await organizer.page.getByLabel("담당").selectOption({ label: friend.name });
  await organizer.page.locator('form button[type="submit"]').click();
  await expect(organizer.page.getByRole("checkbox", { name: "호텔 예약 완료" })).toBeVisible();

  // 친구: "내가 담당"으로 보이고, 완료 체크
  await friend.page.goto(`/trips/${trip.id}/bookings`);
  await expect(friend.page.getByText(/내가 담당/)).toBeVisible();
  await friend.page.getByRole("checkbox", { name: "호텔 예약 완료" }).click();
  await expect(friend.page.getByText("모두 끝났어요")).toBeVisible();

  // 총무 화면에도 새로고침 없이 완료로 바뀐다
  await expect(organizer.page.getByRole("checkbox", { name: "호텔 예약 완료 취소" })).toBeVisible();

  // 공용 준비물: 친구가 넣으면 총무 화면에 실시간으로
  await friend.page.getByRole("tab", { name: "준비물" }).click();
  await organizer.page.getByRole("tab", { name: "준비물" }).click();
  await friend.page.getByLabel("공용 준비물 추가").fill("멀티 어댑터");
  await friend.page.getByLabel("공용 준비물 추가").press("Enter");
  await expect(organizer.page.getByRole("checkbox", { name: "멀티 어댑터 챙김" })).toBeVisible();

  // 개인 준비물은 본인만
  await friend.page.getByLabel("내 준비물 추가").fill("여권");
  await friend.page.getByLabel("내 준비물 추가").press("Enter");
  await expect(friend.page.getByRole("checkbox", { name: "여권 챙김" })).toBeVisible();
  await organizer.page.reload();
  await organizer.page.getByRole("tab", { name: "준비물" }).click();
  await expect(organizer.page.getByRole("checkbox", { name: "멀티 어댑터 챙김" })).toBeVisible();
  await expect(organizer.page.getByRole("checkbox", { name: "여권 챙김" })).toHaveCount(0);

  await organizer.context.close();
  await friend.context.close();
});

/** 제휴 링크: 숙소 할 일은 도시·날짜·인원을 채운 부킹닷컴 검색, 어댑터 같은 준비물은 사러 가는 링크 */
test("제휴 링크: 숙소 찾아보기·준비물 사러 가기", async ({ browser }) => {
  const organizer = await signIn(browser, "총무");
  const trip = await createTripByApi(organizer, {
    title: "제휴 테스트",
    city: "오사카",
    startDate: isoDay(30),
    endDate: isoDay(33),
  });
  const api = organizer.page.request;
  await api.post(`/api/trips/${trip.id}/bookings`, {
    data: { title: "호텔 예약", type: "stay", assigneeId: null, dueDate: null, memo: null },
  });
  await api.post(`/api/trips/${trip.id}/checklist`, { data: { title: "멀티 어댑터", personal: false } });

  await organizer.page.goto(`/trips/${trip.id}/bookings`);
  const stay = organizer.page.getByRole("link", { name: /숙소 찾아보기/ });
  await expect(stay).toBeVisible();
  const href = (await stay.getAttribute("href")) ?? "";
  expect(href).toContain("booking.com");
  expect(href).toContain(`checkin=${isoDay(30)}`);
  expect(href).toContain(`checkout=${isoDay(33)}`);
  expect(await stay.getAttribute("rel")).toContain("sponsored");
  await expect(organizer.page.getByText(/제휴 링크로 예약·구매하면/)).toBeVisible();

  await organizer.page.getByRole("tab", { name: "준비물" }).click();
  const shop = organizer.page.getByRole("link", { name: /사러 가기/ });
  await expect(shop).toHaveAttribute("href", /coupang\.com.*q=/);

  // 챙기면 링크가 사라진다
  await organizer.page.getByRole("checkbox", { name: "멀티 어댑터 챙김" }).click();
  await expect(shop).toHaveCount(0);

  await organizer.context.close();
});
