import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * 웹 단위 테스트 (Vitest). 화면 없이 순수 함수(돈·날짜·정렬·경로)와 작은 로직을 빠르게 확인한다.
 * 화면 흐름은 E2E(Playwright, e2e/)가 맡는다.
 */
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
    // 날짜 계산이 시간대에 따라 달라지지 않는지 보려고 한국 시간으로 고정
    env: { TZ: "Asia/Seoul" },
  },
});
