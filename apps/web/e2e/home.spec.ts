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

  const guide = page.getByRole("dialog", { name: "김총무는 이렇게 써요" });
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
  await me.page.getByRole("dialog").getByRole("button", { name: "닫기" }).click();
  await expect(me.page.getByText("아직 여행이 없어요.")).toBeVisible();
  await expect(me.page.getByRole("link", { name: "새 여행 만들기" })).toBeVisible();
  await expect(me.page.getByRole("link", { name: "카카오로 시작하기" })).toHaveCount(0);
  await me.context.close();
});
