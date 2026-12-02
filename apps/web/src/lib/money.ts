/**
 * 돈 표시·입력. 서버와 주고받는 금액은 "통화의 최소 단위 정수"다 (KRW 10000 → 10000, HKD 123.45 → 12345).
 * 소수 자릿수는 통화마다 다르다(ISO 4217): KRW·JPY·VND 0자리, HKD·USD·EUR 2자리 … 서버(Java Currency)와 같은 기준.
 */

/** 통화의 소수 자릿수 */
export function currencyDigits(currency: string): number {
  try {
    return new Intl.NumberFormat("ko-KR", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    return 2;
  }
}

/** 최소 단위 정수 → "₩131,622", "HK$600.00" */
export function formatMoney(minor: number, currency: string): string {
  const digits = currencyDigits(currency);
  try {
    return new Intl.NumberFormat("ko-KR", {
      style: "currency",
      currency,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(minor / 10 ** digits);
  } catch {
    return `${(minor / 10 ** digits).toFixed(digits)} ${currency}`;
  }
}

/**
 * 사용자가 적은 금액 → 최소 단위 정수. "1,234.5" (HKD) → 123450. 잘못된 값이면 null.
 * 문자열로 자릿수를 맞춰 계산한다: 12.34 * 100 = 1233.9999… 같은 소수 오차를 피하려고.
 */
export function parseMoney(text: string, currency: string): number | null {
  const cleaned = text.replace(/[,\s]/g, "");
  if (!/^\d+(\.\d*)?$/.test(cleaned)) return null;
  const digits = currencyDigits(currency);
  const [whole, frac = ""] = cleaned.split(".");
  if (frac.length > digits) return null;
  const minor = Number(whole + frac.padEnd(digits, "0"));
  return Number.isSafeInteger(minor) && minor > 0 ? minor : null;
}

/** 자주 쓰는 통화 (여행 만들기의 정산 기준 통화 목록과 같은 순서) */
export const currencies = [
  { code: "KRW", label: "원 (KRW)" },
  { code: "JPY", label: "엔 (JPY)" },
  { code: "HKD", label: "홍콩달러 (HKD)" },
  { code: "TWD", label: "대만달러 (TWD)" },
  { code: "THB", label: "바트 (THB)" },
  { code: "VND", label: "동 (VND)" },
  { code: "USD", label: "달러 (USD)" },
  { code: "EUR", label: "유로 (EUR)" },
];
