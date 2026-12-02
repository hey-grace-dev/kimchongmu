import type { Metadata } from "next";
import { SettlementView } from "./SettlementView";

/** 일정·예약 탭과 같은 이유로 instant navigation 검증에서 뺀다 (브라우저에서 로그인 확인 후 그리는 화면) */
export const instant = false;

export const metadata: Metadata = { title: "정산" };

export default function SettlementPage() {
  return <SettlementView />;
}
