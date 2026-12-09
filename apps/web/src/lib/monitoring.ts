/**
 * 오류 알림(Sentry).
 * NEXT_PUBLIC_SENTRY_DSN이 있을 때만 켜진다. 없으면 개발자 도구에 남기기만 한다.
 * Sentry 코드는 처음 오류가 났을 때 불러온다: 오류가 없는 대부분의 방문에서는 JS를 더 받지 않는다.
 * 개인정보(사용자 정보·쿠키·헤더·요청 본문)는 보내지 않는다 (dataCollection).
 */
const DSN = process.env.NEXT_PUBLIC_SENTRY_DSN;

type SentryModule = typeof import("@sentry/browser");
let sentry: Promise<SentryModule> | null = null;

function loadSentry(): Promise<SentryModule> {
  sentry ??= import("@sentry/browser").then((Sentry) => {
    Sentry.init({
      dsn: DSN,
      environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? "development",
      dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
      // 브라우저 전역 오류는 아래 listenForErrors가 대신 넘긴다 (Sentry 코드를 늦게 불러와도 놓치지 않게)
      defaultIntegrations: false,
      integrations: [Sentry.dedupeIntegration(), Sentry.linkedErrorsIntegration()],
    });
    return Sentry;
  });
  return sentry;
}

export function reportError(error: unknown) {
  console.error(error);
  if (!DSN) return;
  void loadSentry().then((Sentry) => Sentry.captureException(error));
}

/** 화면 바깥에서 난 오류(이벤트 처리 중 오류, 처리 안 된 Promise 거절)도 보낸다. 앱 시작 때 한 번 부른다 */
export function listenForErrors(): () => void {
  if (!DSN) return () => {};
  const onError = (e: ErrorEvent) => reportError(e.error ?? e.message);
  const onRejection = (e: PromiseRejectionEvent) => reportError(e.reason);
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);
  return () => {
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onRejection);
  };
}
