import { defineConfig, devices } from "@playwright/test";

/**
 * 자동 화면 테스트 (Playwright)
 * - 실제 사용자처럼 브라우저를 열어 누르고 입력해 본다. 휴대폰 크기(Pixel 7)로.
 * - 배포와 같은 프로덕션 빌드(next build && next start -p 3100)에 대고 돌린다.
 *   오프라인용 서비스 워커는 프로덕션에서만 켜지기 때문이다.
 * - API는 TEST_LOGIN=true로 켜 둔다 (카카오 대신 이름만으로 로그인).
 *
 * 로컬 실행: API(TEST_LOGIN=true) + pnpm build && pnpm start -p 3100 를 켠 뒤 `pnpm e2e`
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3100",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "mobile", use: { ...devices["Pixel 7"] } }],
});
