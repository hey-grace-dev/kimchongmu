import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

/**
 * 첫 화면: 처음 오면 사용법 팝업이 뜨고, "다시 보지 않기"를 누르면 다시 들어와도 안 뜬다.
 * 로그인 전에는 카카오 로그인 버튼, 로그인 후에는 내 여행 목록과 새 여행 만들기.
 */
test("첫 화면 - 사용법 팝업과 로그인 전후 화면", async ({ browser }) => {
  const guest = await browser.newContext();
  const page = await guest.newPage();
  await page.goto("/");

  const guide = page.getByRole("dialog", { name: /김총무가 같이 챙길게요/ });
  await expect(guide).toBeVisible();
  await expect(guide.getByRole("listitem")).toHaveCount(4);
  await guide.getByRole("button", { name: "다시 보지 않기" }).click();
  await expect(guide).toHaveCount(0);
  await expect(page.getByRole("link", { name: "카카오로 시작하기" })).toBeVisible();

  // 새로 들어와도(새 탭) 저절로 뜨지 않고, "김총무 사용법"으로는 다시 볼 수 있다
  const again = await guest.newPage();
  await again.goto("/");
  await expect(again.getByRole("link", { name: "카카오로 시작하기" })).toBeVisible();
  await expect(again.getByRole("dialog")).toHaveCount(0);
  await again.getByRole("button", { name: "김총무 사용법" }).click();
  await again.getByRole("dialog").getByRole("button", { name: "닫기" }).click();
  await expect(again.getByRole("dialog")).toHaveCount(0);
  await guest.close();

  // 로그인 후: 여행이 없으면 안내 + 새 여행 만들기 (카카오 버튼은 없다)
  const me = await signIn(browser, "첫화면");
  await me.page.goto("/");
  await me.page.getByRole("dialog").getByRole("button", { name: "닫기" }).click(); // 오른쪽 위 X
  await expect(me.page.getByText("아직 여행이 없어요.")).toBeVisible();
  await expect(me.page.getByRole("link", { name: "새 여행 만들기" })).toBeVisible();
  await expect(me.page.getByRole("link", { name: "카카오로 시작하기" })).toHaveCount(0);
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
  // 사용법 서랍은 미리 꺼 둔다
  await page.addInitScript(() => localStorage.setItem("kimchongmu:guide-hidden", "1"));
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
