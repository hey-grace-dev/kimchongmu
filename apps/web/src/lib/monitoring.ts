/**
 * 오류 알림 연결점. 지금은 개발자 도구에 남기기만 한다.
 * 오류 알림 서비스(Sentry)를 켜면 이 함수가 그쪽으로도 보낸다 (C 단계에서 연결).
 */
export function reportError(error: unknown) {
  console.error(error);
}
