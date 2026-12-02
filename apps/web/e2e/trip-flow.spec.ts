import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

/**
 * 핵심 흐름: 총무가 여행을 만들고 → 친구가 초대 링크로 들어와 → 후보를 올리면
 * 총무 화면에 새로고침 없이(실시간) 나타나고 → 총무가 투표한다.
 */
test("여행 만들기 → 초대 링크로 참여 → 후보 올리기가 실시간으로 보이고 투표", async ({ browser }) => {
  const organizer = await signIn(browser, "총무");
  const friend = await signIn(browser, "친구");

  // 1. 총무: 화면에서 여행 만들기
  await organizer.page.goto("/trips/new");
  await organizer.page.getByLabel("여행 이름").fill("자동 테스트 여행");
  await organizer.page.getByRole("button", { name: "여행 만들기" }).click();
  await expect(organizer.page).toHaveURL(/\/trips\/\d+$/);
  await expect(organizer.page.getByRole("heading", { name: "자동 테스트 여행" })).toBeVisible();
  const tripId = Number(organizer.page.url().split("/").pop());

  // 2. 친구: 초대 링크 열고 참여하기
  const trip = await (await organizer.page.request.get(`/api/trips/${tripId}`)).json();
  await friend.page.goto(`/invite/${trip.inviteCode}`);
  await friend.page.getByRole("button", { name: "참여하기" }).click();
  await expect(friend.page).toHaveURL(new RegExp(`/trips/${tripId}$`));
  await expect(friend.page.getByText(`${organizer.name}`).first()).toBeVisible();

  // 3. 친구: 후보 올리기
  await friend.page.getByRole("button", { name: "후보 올리기" }).click();
  await friend.page.getByLabel("이름").fill("딤섬 맛집");
  await friend.page.getByRole("button", { name: "후보로 올리기" }).click();
  await expect(friend.page.getByText("딤섬 맛집").first()).toBeVisible();

  // 4. 총무: 새로고침 없이 후보가 나타나고, 투표할 수 있다
  const vote = organizer.page.getByRole("button", { name: "딤섬 맛집에 투표" });
  await expect(vote).toBeVisible();
  await vote.click();
  await expect(organizer.page.getByRole("button", { name: "딤섬 맛집 투표 취소" })).toHaveAttribute("aria-pressed", "true");

  await organizer.context.close();
  await friend.context.close();
});
