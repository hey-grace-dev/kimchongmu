import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

/**
 * 첫 화면: 로그인 전에는 소개 페이지(이렇게 써요·화면 미리보기·질문)와 시작 버튼 두 개.
 * "로그인 없이 둘러보기"를 누르면 예시 여행으로 바로 들어가고, 맨 위에 둘러보는 중 안내가 뜬다.
 * 로그인 후에는 소개 대신 내 여행 목록과 새 여행 만들기.
 */
test("첫 화면 - 소개 페이지와 로그인 없이 둘러보기", async ({ browser }) => {
  const guest = await browser.newContext();
  const page = await guest.newPage();
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "이렇게 써요" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "자주 묻는 질문" })).toBeAttached();
  await expect(page.getByRole("img", { name: "날짜별 일정과 동선 지도" })).toBeAttached();
  // 시작 버튼은 위·아래 두 벌. 사용법 팝업은 더 없다
  await expect(page.getByRole("link", { name: "카카오로 시작하기" })).toHaveCount(2);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.getByRole("button", { name: "로그인 없이 둘러보기" }).first().click();
  await expect(page).toHaveURL(/\/trips\/\d+$/);
  await expect(page.getByText(/예시 여행을 둘러보는 중이에요/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "오사카 먹방 여행" })).toBeVisible();
  await expect(page.getByText("도톤보리").first()).toBeVisible();
  await guest.close();

  // 로그인 후: 여행이 없으면 안내 + 새 여행 만들기 (소개·시작 버튼은 없다)
  const me = await signIn(browser, "첫화면");
  await me.page.goto("/");
  await expect(me.page.getByText("아직 여행이 없어요.")).toBeVisible();
  await expect(me.page.getByRole("link", { name: "새 여행 만들기" })).toBeVisible();
  await expect(me.page.getByRole("link", { name: "카카오로 시작하기" })).toHaveCount(0);
  await expect(me.page.getByRole("button", { name: "로그인 없이 둘러보기" })).toHaveCount(0);
  await expect(me.page.getByText(/예시 여행을 둘러보는 중/)).toHaveCount(0);
  await me.context.close();
});

/** 내 여행: 줄을 왼쪽으로 밀면 삭제 버튼이 나오고, 한 번 더 확인하면 목록에서 사라진다 */
test("내 여행 - 왼쪽으로 밀어서 삭제", async ({ browser }) => {
  const me = await signIn(browser, "밀어삭제");
  const { page } = me;
  for (const title of ["남길 여행", "지울 여행"]) {
    const res = await page.request.post("/api/trips", { data: { title } });
    if (!res.ok()) throw new Error(`여행 만들기 실패: ${res.status()}`);
  }
  await page.goto("/");

  const row = page.getByRole("link", { name: /지울 여행/ });
  await expect(row).toBeVisible();
  const box = (await row.boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width - 20, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 80, y, { steps: 5 });
  await page.mouse.move(box.x + box.width - 140, y, { steps: 5 });
  await page.mouse.up();
  await expect(page).toHaveURL(/\/$/); // 밀고 놓은 것은 링크로 넘어가지 않는다

  await page.getByRole("button", { name: "지울 여행 삭제" }).click();
  const confirm = page.getByRole("alertdialog");
  await expect(confirm).toContainText("되돌릴 수 없어요");
  // 바깥(어두운 배경)을 누르면 닫힌다 → 다시 열어서 삭제
  await page.mouse.click(10, 10);
  await expect(confirm).toHaveCount(0);
  await page.getByRole("button", { name: "지울 여행 삭제" }).click();
  await confirm.getByRole("button", { name: "삭제" }).click();

  await expect(page.getByRole("link", { name: /지울 여행/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /남길 여행/ })).toBeVisible();
  await me.context.close();
});
