import type { Metadata } from "next";
import { BookingsView } from "./BookingsView";

/**
 * 이 탭은 TripShell이 브라우저에서 로그인·멤버 여부를 확인한 뒤에야 그린다(여행 정보가 사람마다 다르다).
 * 그래서 Next.js가 미리 그려 "바로 이동(instant navigation)"을 검증할 수 없다. 검증 대상에서 뺀다.
 */
export const instant = false;

export const metadata: Metadata = { title: "예약·할 일" };

export default function BookingsPage() {
  return <BookingsView />;
}
