/**
 * "2027-01-10", "2027-01-13" → "2027년 1월 10일 – 1월 13일"
 * 날짜 문자열을 직접 나눠서 쓴다. new Date("2027-01-10")는 UTC 자정으로 해석돼
 * 시간대에 따라 하루가 밀릴 수 있기 때문.
 */
export function formatDateRange(start: string | null, end: string | null): string | null {
  if (!start) return null;
  const s = parse(start);
  const head = `${s.y}년 ${s.m}월 ${s.d}일`;
  if (!end || end === start) return head;
  const e = parse(end);
  if (e.y !== s.y) return `${head} – ${e.y}년 ${e.m}월 ${e.d}일`;
  return `${head} – ${e.m}월 ${e.d}일`;
}

/**
 * 짧은 기간 (여행 첫 화면 머리용): 올해면 연도를 빼고, 같은 달이면 끝 날짜의 달도 뺀다.
 * 예) "12월 20일 – 22일", "12월 30일 – 1월 2일", "2027년 3월 1일 – 3일"
 */
export function formatDateRangeShort(start: string | null, end: string | null, thisYear = new Date().getFullYear()): string | null {
  if (!start) return null;
  const s = parse(start);
  const head = `${s.y === thisYear ? "" : `${s.y}년 `}${s.m}월 ${s.d}일`;
  if (!end || end === start) return head;
  const e = parse(end);
  if (e.y !== s.y) return `${head} – ${e.y}년 ${e.m}월 ${e.d}일`;
  return e.m === s.m ? `${head} – ${e.d}일` : `${head} – ${e.m}월 ${e.d}일`;
}

function parse(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return { y, m, d };
}

/** 여행 정보를 한 줄로: "홍콩 · 2027년 1월 10일 – 1월 13일" */
export function tripSubtitle(trip: { city: string | null; startDate: string | null; endDate: string | null }) {
  return [trip.city, formatDateRange(trip.startDate, trip.endDate)].filter(Boolean).join(" · ");
}

/**
 * 여행 기간의 날짜들: ("2027-01-10", "2027-01-12") → ["2027-01-10", "2027-01-11", "2027-01-12"]
 * Date.UTC로 계산해 시간대·서머타임 때문에 하루가 밀리거나 겹치지 않게 한다.
 */
export function daysBetween(start: string, end: string): string[] {
  const toUtc = (date: string) => {
    const { y, m, d } = parse(date);
    return Date.UTC(y, m - 1, d);
  };
  const days: string[] = [];
  for (let t = toUtc(start); t <= toUtc(end); t += 86_400_000) {
    days.push(new Date(t).toISOString().slice(0, 10));
  }
  return days;
}

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

/** "2027-01-10" → "일" */
export function weekdayOf(date: string): string {
  const { y, m, d } = parse(date);
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

/** "2027-01-10" → "1월 10일 (일)" */
export function formatDay(date: string): string {
  const { m, d } = parse(date);
  return `${m}월 ${d}일 (${weekdayOf(date)})`;
}

/** "2027-01-10" → "1.10" (좁은 칸에 짧게) */
export function shortDate(date: string): string {
  const { m, d } = parse(date);
  return `${m}.${d}`;
}

/** 오늘 날짜 "2026-12-02" (이 기기의 시간대 기준) */
export function todayIso(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 두 날짜 사이 일수 ("2027-01-10" → "2027-01-13" = 3). UTC로 계산해 시간대·서머타임 영향을 받지 않는다 */
export function daysUntil(from: string, to: string): number {
  const utc = (date: string) => {
    const { y, m, d } = parse(date);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((utc(to) - utc(from)) / 86_400_000);
}

/** 여행이 오늘 기준으로 어디쯤인지. 날짜가 없으면 "undated" */
export type TripTiming =
  | { kind: "upcoming"; days: number } // 시작까지 n일 (D-n)
  | { kind: "ongoing"; day: number } // 여행 중 n일차
  | { kind: "past" }
  | { kind: "undated" };

export function tripTiming(trip: { startDate: string | null; endDate: string | null }, today = todayIso()): TripTiming {
  const { startDate: start, endDate: end } = trip;
  if (!start) return { kind: "undated" };
  if (today < start) return { kind: "upcoming", days: daysUntil(today, start) };
  if (end && today > end) return { kind: "past" };
  if (!end && today > start) return { kind: "past" };
  return { kind: "ongoing", day: daysUntil(start, today) + 1 };
}

/** 짧은 D-day 표시: "D-12" / "D-DAY" / "여행 중" / "날짜 미정" / "다녀옴" */
export function dDayLabel(timing: TripTiming): string {
  switch (timing.kind) {
    case "upcoming":
      return timing.days === 0 ? "D-DAY" : `D-${timing.days}`;
    case "ongoing":
      return timing.day === 1 ? "D-DAY" : `${timing.day}일차`;
    case "past":
      return "다녀옴";
    case "undated":
      return "날짜 미정";
  }
}
