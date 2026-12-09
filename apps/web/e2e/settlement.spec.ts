import { expect, test } from "@playwright/test";
import { createTripByApi, joinByApi, signIn } from "./helpers";

/** 받을 사람이 송금 링크를 넣으면, 보낼 사람 정산 화면에 "송금하기" 버튼이 생긴다 */
test("정산 - 송금 링크를 넣으면 보낼 사람에게 송금하기 버튼", async ({ browser }) => {
  const payer = await signIn(browser, "총무");
  const friend = await signIn(browser, "친구");
  const trip = await createTripByApi(payer, { title: "정산 여행", baseCurrency: "KRW" });
  await joinByApi(friend, trip.inviteCode);
  const members = (await (await payer.page.request.get(`/api/trips/${trip.id}`)).json()).members as { id: number }[];
  const me = await (await payer.page.request.get("/api/me")).json();
  const add = await payer.page.request.post(`/api/trips/${trip.id}/expenses`, {
    data: { title: "숙소", amount: 20000, currency: "KRW", rateToBase: 1, payerId: me.id, participantIds: members.map((m) => m.id) },
  });
  expect(add.ok()).toBeTruthy();

  // 받을 사람(총무): 정산 화면에서 송금 링크 넣기
  await payer.page.goto(`/trips/${trip.id}/settlement`);
  await payer.page.getByRole("button", { name: /내 송금 링크 넣기/ }).click();
  await payer.page.getByRole("textbox", { name: "링크" }).fill("https://evil.example/minji");
  await payer.page.getByRole("button", { name: "저장" }).click();
  await expect(payer.page.getByText("토스(toss.me)나 카카오페이 송금 링크만 넣을 수 있어요")).toBeVisible();
  await payer.page.getByRole("textbox", { name: "링크" }).fill("toss.me/minji");
  await payer.page.getByRole("button", { name: "저장" }).click();
  await expect(payer.page.getByText("송금 링크를 저장했어요")).toBeVisible();
  await expect(payer.page.getByRole("button", { name: "내 송금 링크 바꾸기" })).toBeVisible();

  // 보낼 사람(친구): 송금하기 버튼이 보인다 (누르면 토스가 열리므로 테스트에서는 누르지 않는다)
  await friend.page.goto(`/trips/${trip.id}/settlement`);
  await expect(friend.page.getByRole("button", { name: `${payer.name}님에게 송금하기` })).toBeVisible();

  await payer.context.close();
  await friend.context.close();
});

/** 인터넷이 끊긴 채 기록한 지출은 버리지 않고 모아 두었다가, 연결되면 자동으로 보낸다 */
test("정산 - 오프라인에서 기록한 지출은 연결되면 자동으로 보낸다", async ({ browser }) => {
  const me = await signIn(browser, "총무");
  const trip = await createTripByApi(me, { title: "로밍 여행", baseCurrency: "KRW" });
  await me.page.goto(`/trips/${trip.id}/settlement`);
  await expect(me.page.getByText("아직 기록한 지출이 없어요")).toBeVisible();

  await me.context.setOffline(true);
  await me.page.getByRole("button", { name: "지출 기록" }).click();
  await me.page.getByLabel("어디에 썼나요").fill("편의점");
  await me.page.getByLabel("금액").fill("3500");
  await me.page.getByRole("button", { name: "기록하기" }).click();
  await expect(me.page.getByText(/저장해 뒀어요. 인터넷이 연결되면 자동으로 보낼게요/)).toBeVisible();
  await expect(me.page.getByText("인터넷이 연결되면 보내요 · 정산에는 아직 안 들어갔어요")).toBeVisible();

  await me.context.setOffline(false);
  await expect(me.page.getByText("저장해 둔 지출 1건을 보냈어요")).toBeVisible();
  await expect(me.page.getByText("인터넷이 연결되면 보내요 · 정산에는 아직 안 들어갔어요")).toHaveCount(0);
  await expect(me.page.getByText("편의점", { exact: true })).toBeVisible();
  const saved = await (await me.page.request.get(`/api/trips/${trip.id}/expenses`)).json();
  expect(saved).toHaveLength(1); // 한 번만 보냈다

  await me.context.close();
});
