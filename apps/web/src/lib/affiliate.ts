/**
 * 제휴 링크 (수익화 1단계)
 *
 * 사용자가 어차피 예약·구매할 것을 여행 정보(도시·날짜·인원)를 채운 검색 링크로 연결한다.
 * 제휴 ID가 있으면 링크에 붙여 예약·구매 때 수수료를 받는다. 제휴 ID가 없어도 링크는 그대로 쓸 수 있다.
 *
 * 제휴 ID는 공개돼도 되는 값이라 NEXT_PUBLIC_ 환경 변수로 둔다 (Vercel 환경 변수에 넣으면 된다).
 * - NEXT_PUBLIC_BOOKING_AID: 부킹닷컴 제휴 ID(aid) → 숙소
 * - NEXT_PUBLIC_KLOOK_AID: 클룩 제휴 ID(aid) → 입장권·투어·eSIM
 * - 쿠팡(준비물): 파트너스는 검색 링크에 ID를 붙이는 방식이 아니라 파트너스 API로 링크를 따로 만들어야 한다.
 *   지금은 일반 검색 링크로 연결만 하고, 파트너스 가입 뒤 API 연동을 붙인다
 *
 * 개인정보: 링크에는 도시·날짜·인원 수·장소/물건 이름만 들어간다. 이름·연락처 같은 개인정보는 넣지 않는다.
 */

const BOOKING_AID = process.env.NEXT_PUBLIC_BOOKING_AID;
const KLOOK_AID = process.env.NEXT_PUBLIC_KLOOK_AID;

/** 제휴 링크에 붙이는 rel. 검색엔진에 광고 링크임을 알린다 */
export const AFFILIATE_REL = "sponsored noopener noreferrer";

/** 화면에 보이는 제휴 안내 한 줄 */
export const AFFILIATE_NOTICE = "제휴 링크로 예약·구매하면 김총무가 수수료를 받을 수 있어요. 가격은 같아요.";

export type TripInfo = { city: string | null; startDate: string | null; endDate: string | null; people: number };

/** 숙소: 부킹닷컴 검색 (도시·체크인·체크아웃·인원을 채워서) */
export function stayUrl(trip: TripInfo): string | null {
  if (!trip.city) return null;
  const params = new URLSearchParams({ ss: trip.city, group_adults: String(Math.max(1, trip.people)), no_rooms: "1" });
  if (trip.startDate && trip.endDate && trip.endDate > trip.startDate) {
    params.set("checkin", trip.startDate);
    params.set("checkout", trip.endDate);
  }
  if (BOOKING_AID) params.set("aid", BOOKING_AID);
  return `https://www.booking.com/searchresults.ko.html?${params.toString()}`;
}

/** 입장권·투어·eSIM: 클룩 검색 */
export function klookUrl(query: string): string {
  const params = new URLSearchParams({ query: query.trim() });
  if (KLOOK_AID) params.set("aid", KLOOK_AID);
  return `https://www.klook.com/ko/search/result/?${params.toString()}`;
}

/** 준비물: 쿠팡 검색 */
export function shopUrl(query: string): string {
  return `https://www.coupang.com/np/search?${new URLSearchParams({ q: query.trim() }).toString()}`;
}

/**
 * 예약·할 일 카드에 붙일 링크. 숙소는 부킹닷컴, 티켓은 클룩.
 * 항공은 믿을 만한 검색 주소 형식이 없어(공항 코드가 필요) 아직 붙이지 않는다.
 */
export function bookingLink(type: string, title: string, trip: TripInfo): { href: string; label: string } | null {
  if (type === "stay") {
    const href = stayUrl(trip);
    return href ? { href, label: `숙소 찾아보기 · ${trip.people}명` } : null;
  }
  if (type === "ticket") {
    const query = trip.city && !title.includes(trip.city) ? `${trip.city} ${title}` : title;
    return { href: klookUrl(query), label: "입장권·투어 찾아보기" };
  }
  return null;
}

/** 준비물 이름 → 사러 갈 곳. 유심·eSIM은 클룩(여행지 이름과 함께), 물건은 쿠팡. 해당 없으면 null */
const SIM = /유심|e-?sim|이심|데이터|포켓\s?와이파이|와이파이\s?도시락/i;
const GOODS = /어댑터|돼지코|변환\s?플러그|보조\s?배터리|충전기|케이블|상비약|멀미약|소화제|파스|선크림|자외선|우산|우비|목베개|안대|귀마개|지퍼백|세면|칫솔|치약|수건|슬리퍼|캐리어|여행용|압축|파우치|자물쇠|선글라스|모자|물티슈|휴지|마스크/;

export function checklistLink(title: string, city: string | null): { href: string; label: string } | null {
  if (SIM.test(title)) return { href: klookUrl(`${city ?? ""} eSIM`.trim()), label: "eSIM 보기" };
  if (GOODS.test(title)) return { href: shopUrl(title), label: "사러 가기" };
  return null;
}
