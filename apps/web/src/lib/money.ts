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

/** 한국 여행자가 자주 쓰는 통화 (위쪽에 따로 보여준다) */
export const POPULAR_CURRENCIES = ["KRW", "USD", "JPY", "EUR", "CNY", "HKD", "TWD", "THB", "VND", "SGD", "PHP", "MYR", "IDR", "AUD", "GBP", "CAD", "CHF", "NZD", "MOP", "MNT"];

export type CurrencyOption = { code: string; label: string };

/** "HKD · 홍콩 달러". 좁은 칸에서 잘려도 코드가 보이게 코드를 앞에. 이름은 브라우저가 아는 한국어 이름 */
function label(code: string, names: Intl.DisplayNames | null): string {
  const name = names?.of(code);
  return name && name !== code ? `${code} · ${name}` : code;
}

/**
 * 통화 선택지: 자주 쓰는 통화 + 나머지 전 세계 통화(한국어 이름 가나다순).
 * 목록은 브라우저(Intl)가 아는 ISO 4217 통화 전체라 따로 관리하지 않아도 된다.
 */
export function currencyOptions(): { popular: CurrencyOption[]; others: CurrencyOption[] } {
  let names: Intl.DisplayNames | null = null;
  let all: string[] = POPULAR_CURRENCIES;
  try {
    names = new Intl.DisplayNames("ko", { type: "currency" });
    all = Intl.supportedValuesOf("currency");
  } catch {
    // 아주 오래된 브라우저면 자주 쓰는 통화만
  }
  const popular = POPULAR_CURRENCIES.map((code) => ({ code, label: label(code, names) }));
  const others = all
    .filter((code) => !POPULAR_CURRENCIES.includes(code))
    .map((code) => ({ code, label: label(code, names) }))
    .sort((a, b) => a.label.localeCompare(b.label, "ko"));
  return { popular, others };
}
