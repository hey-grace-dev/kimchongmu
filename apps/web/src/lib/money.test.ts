import { describe, expect, it } from "vitest";
import { currencyDigits, formatMoney, parseMoney } from "./money";

describe("돈: 최소 단위 정수로 다루기", () => {
  it("통화마다 소수 자릿수가 다르다 (서버의 Java Currency와 같은 기준)", () => {
    expect(currencyDigits("KRW")).toBe(0);
    expect(currencyDigits("JPY")).toBe(0);
    expect(currencyDigits("HKD")).toBe(2);
    expect(currencyDigits("USD")).toBe(2);
  });

  it("최소 단위 → 화면 표시", () => {
    expect(formatMoney(131622, "KRW")).toBe("₩131,622");
    expect(formatMoney(60000, "HKD")).toBe("HK$600.00");
    expect(formatMoney(0, "KRW")).toBe("₩0");
  });

  it("입력 → 최소 단위. 소수 오차 없이 (12.34 × 100 = 1233.999… 문제)", () => {
    expect(parseMoney("12.34", "HKD")).toBe(1234);
    expect(parseMoney("1,234.5", "HKD")).toBe(123450);
    expect(parseMoney("0.1", "USD")).toBe(10);
    expect(parseMoney("35,000", "KRW")).toBe(35000);
  });

  it("잘못된 입력은 null: 음수·0·글자·자릿수 초과·너무 큰 수", () => {
    expect(parseMoney("-100", "KRW")).toBeNull();
    expect(parseMoney("0", "KRW")).toBeNull();
    expect(parseMoney("만원", "KRW")).toBeNull();
    expect(parseMoney("10.5", "KRW")).toBeNull(); // 원에는 소수가 없다
    expect(parseMoney("1.234", "USD")).toBeNull();
    expect(parseMoney("99999999999999999999", "KRW")).toBeNull();
  });
});
