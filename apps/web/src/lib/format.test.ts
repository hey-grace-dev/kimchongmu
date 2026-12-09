import { describe, expect, it } from "vitest";
import { daysUntil, dDayLabel, formatDateRange, formatDateRangeShort, tripTiming } from "./format";
import { dueLabel } from "./bookings";

describe("날짜 표시", () => {
  it("기간: 같은 해면 끝의 연도를, 같은 날이면 끝을 뺀다", () => {
    expect(formatDateRange("2027-01-10", "2027-01-13")).toBe("2027년 1월 10일 – 1월 13일");
    expect(formatDateRange("2026-12-30", "2027-01-02")).toBe("2026년 12월 30일 – 2027년 1월 2일");
    expect(formatDateRange("2027-01-10", "2027-01-10")).toBe("2027년 1월 10일");
    expect(formatDateRange(null, null)).toBeNull();
  });

  it("짧은 기간: 올해면 연도도, 같은 달이면 끝의 달도 뺀다", () => {
    expect(formatDateRangeShort("2026-12-20", "2026-12-22", 2026)).toBe("12월 20일 – 22일");
    expect(formatDateRangeShort("2026-12-30", "2027-01-02", 2026)).toBe("12월 30일 – 2027년 1월 2일");
    expect(formatDateRangeShort("2027-03-01", "2027-03-03", 2026)).toBe("2027년 3월 1일 – 3일");
  });

  it("일수 계산은 시간대·서머타임과 상관없다", () => {
    expect(daysUntil("2027-01-10", "2027-01-13")).toBe(3);
    expect(daysUntil("2026-12-31", "2027-01-01")).toBe(1);
    expect(daysUntil("2027-03-27", "2027-03-29")).toBe(2); // 유럽 서머타임 시작 주말
  });
});

describe("D-day", () => {
  const trip = { startDate: "2027-01-10", endDate: "2027-01-13" };
  it.each([
    ["2027-01-01", "D-9"],
    ["2027-01-10", "D-DAY"],
    ["2027-01-11", "2일차"],
    ["2027-01-13", "4일차"],
    ["2027-01-14", "다녀옴"],
  ])("%s → %s", (today, label) => {
    expect(dDayLabel(tripTiming(trip, today))).toBe(label);
  });

  it("날짜가 없으면 날짜 미정, 끝 날짜가 없으면 시작 다음 날부터 다녀옴", () => {
    expect(dDayLabel(tripTiming({ startDate: null, endDate: null }, "2027-01-01"))).toBe("날짜 미정");
    expect(dDayLabel(tripTiming({ startDate: "2027-01-10", endDate: null }, "2027-01-11"))).toBe("다녀옴");
  });

  it("할 일 마감: 지남은 빨강, 3일 이내는 주황", () => {
    expect(dueLabel("2027-01-08", "2027-01-10")).toEqual({ text: "2일 지남", tone: "danger" });
    expect(dueLabel("2027-01-10", "2027-01-10")).toEqual({ text: "오늘 마감", tone: "warning" });
    expect(dueLabel("2027-01-13", "2027-01-10")).toEqual({ text: "D-3", tone: "warning" });
    expect(dueLabel("2027-01-20", "2027-01-10")).toEqual({ text: "D-10", tone: "muted" });
  });
});
