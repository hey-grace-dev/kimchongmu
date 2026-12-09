"use client";

import { useEffect } from "react";
import { listenForErrors } from "@/lib/monitoring";

/** 화면 밖 오류도 오류 알림으로 보내게 한 번 연결한다 (Sentry 주소가 없으면 아무것도 안 함) */
export function ErrorReporting() {
  useEffect(() => listenForErrors(), []);
  return null;
}
