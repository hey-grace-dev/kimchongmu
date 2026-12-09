# 김총무 — 단체 여행, 카톡 링크 하나로 정리

> 친구들은 앱 설치 없이 링크로 들어와 가고 싶은 곳에 투표하고, 총무는 남은 일만 챙기면 되는 단체 여행 웹앱(PWA)

**[▶ 배포 사이트 바로 가기](https://kimchongmu-ten.vercel.app)** — 첫 화면의 **"로그인 없이 둘러보기"** 를 누르면 카카오 로그인 없이 예시 여행으로 바로 써 볼 수 있습니다 · 기획서: [Claude 문서](https://claude.ai/artifact/AV84emvACpwD7PMA9zFLCe)

| 여행 홈 · 장소 투표 | 일정 · 동선 지도 | 예약 · 할 일 | 정산 |
| :---: | :---: | :---: | :---: |
| <img src="docs/images/home.png" width="200" alt="여행 홈: 남은 일 요약과 장소 후보·투표"> | <img src="docs/images/itinerary.png" width="200" alt="날짜별 일정과 동선 지도"> | <img src="docs/images/bookings.png" width="200" alt="예약·할 일 담당자와 진행 막대"> | <img src="docs/images/settlement.png" width="200" alt="다통화 정산과 최소 송금"> |

<sub>캡처는 데모 데이터(오사카, 민지·지수·수아·하늘)로 찍었습니다.</sub>

## 한눈에

| 항목 | 내용 |
| --- | --- |
| 기간 | 2026.11 ~ (1인 프로젝트, 주 5시간 목표로 시작) |
| 역할 | 기획 · 화면 설계 · 프론트엔드 · 백엔드 · 배포 · 운영 |
| 프론트엔드 | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, shadcn/ui(Base UI), TanStack Query, dnd-kit, MapLibre, embla |
| 백엔드 | Spring Boot 3.5 + Kotlin, PostgreSQL(Neon), Flyway |
| 인프라 | Vercel(웹) · Render(API, Docker) · GitHub Actions(CI, 아침 알림) |
| 테스트 | Playwright E2E(휴대폰 화면, 여러 사용자 동시 시나리오) · API 통합 테스트 · PR마다 CI |

## 왜 만들었나

단체 여행 총무는 의견 모으기, 결정, 예약 챙기기, 돈 정리까지 혼자 떠안습니다.
기존 여행 앱은 **일정표 만들기**에 집중하고, 친구 모두에게 **앱 설치**를 요구합니다.

김총무는 세 가지에 집중했습니다.

1. **설치 없는 웹 링크**: 카톡 단톡방에 링크 하나 → 카카오 로그인 → 바로 참여
2. **결정 중심**: 후보 올리기 → 투표 → 총무 확정 → 날짜별 일정
3. **총무 대시보드**: 남은 할 일, 마감 지난 예약, 받을 돈·낼 돈이 첫 화면에

## 주요 기능

- **장소 후보·투표**: Google Places로 검색해 올리고, 하트로 투표, 총무가 확정. 다른 사람 화면에 1~2초 안에 반영
- **일정**: 확정한 장소를 날짜별로 끌어 놓기, 동선 지도(번호 핀·거리·도보 시간), 더 짧은 순서 제안
- **예약·할 일**: 담당자·마감일·바우처 파일, 공용/개인 준비물, 숙소·티켓 제휴 링크
- **정산**: 여러 통화 지출 → 기준 통화로 환산 → 최소 송금 횟수
- **당일 모드**: 지금·다음 일정, 택시 기사에게 보여줄 현지어 주소, 바우처를 한곳에. **인터넷이 끊겨도 열림**
- **알림**: 할 일을 맡기면 웹 푸시, 매일 아침 마감 알림

## 기술적 도전

### 1. 여러 명이 동시에 고치는 화면 (실시간 동기화)
- **문제**: 친구 4명이 같은 후보 목록·일정을 동시에 보고 고친다. 새로고침 없이 맞아야 하고, 내 동작은 즉시 보여야 한다.
- **선택**: 서버는 SSE로 "무엇이 바뀌었는지"만 알리고, 화면은 TanStack Query로 해당 목록만 다시 불러온다. 내 동작은 낙관적 업데이트로 먼저 반영한다.
  WebSocket 대신 SSE를 고른 이유는 쓰기는 REST로 충분하고, 읽기 알림만 필요했기 때문이다.
- **세부**: 연결이 열릴 때마다 한 번 다시 불러와 끊긴 동안 놓친 변경을 메우고, 탭이 숨겨지면 연결을 닫는다. 내가 고치는 중에 온 알림은 무시해 깜빡임을 막았다 ([useTripEvents.ts](apps/web/src/lib/useTripEvents.ts)).
- **겪은 문제**: 로컬에선 되는데 배포에서 실시간이 안 왔다. Next.js 프록시가 응답을 gzip으로 압축하며 이벤트를 붙잡고 있었다 → `Cache-Control: no-transform`으로 해결.

### 2. 일정 동시 편집 충돌
- 순서를 "몇 번째"가 아닌 **"누구 다음"** 으로 옮겨, 그사이 다른 사람이 항목을 넣어도 의도한 자리에 들어가게 했다.
- 항목마다 `version`을 두는 **낙관적 잠금**: 충돌하면 409 → 화면은 내가 고친 칸만 남기고 나머지를 최신 값으로 합친다.
- 동시에 옮길 때 PostgreSQL deadlock이 나는 것을 테스트로 재현하고, 여행 단위 잠금으로 해결했다.

### 3. 해외에서 데이터가 끊겨도 열리는 당일 모드 (오프라인)
- 서비스 워커를 직접 작성해 여행을 열면 다섯 화면 + 데이터 + 바우처를 뒤에서 저장한다 ([sw.js](apps/web/public/sw.js)).
- 네트워크 우선, 4초 넘게 응답이 없으면 저장본. 로그아웃하면 저장본을 지워 개인정보가 남지 않게 했다.
- E2E로 "한 번 연 뒤 인터넷을 끊어도 당일 모드가 열리는지" 확인한다.

### 4. 모바일 손맛
- 카톡 인앱 브라우저·작은 화면 기준으로 설계했다. 바텀시트, 스켈레톤(화면마다 실제와 같은 모양), 탭 밀어 넘기기.
- **손짓 충돌 규칙**: 지도·밀기 카드·가로 스크롤·입력칸에서 시작한 손짓은 탭 넘기기로 처리하지 않는다 ([useTabSwipe.ts](apps/web/src/components/useTabSwipe.ts)). 드래그는 손잡이로만 시작해 스크롤과 겹치지 않게 했다.
- 키보드로도 일정 순서를 바꿀 수 있게 했다(dnd-kit 키보드 센서).

### 5. 외부 API 비용 관리
- Google Places는 사진 호출이 비용의 대부분이었다. 사진 주소를 DB에 기억하고, 크기를 하나로 통일하고, 요금 종류별 **하루 상한**을 두었다.
- 상한을 넘으면 기능이 멈추지 않고 이모지·직접 입력으로 자연스럽게 바뀐다. 무료 한도 안에서 운영된다.

### 6. 정산 금액의 정확도
- 금액은 통화별 최소 단위 정수로 다루고, 지출 시점 환율을 저장해 결과가 나중에 바뀌지 않게 했다.
- 나누기는 "가장 큰 나머지" 방식으로 합이 항상 맞고, 무작위 200회 테스트로 "송금 후 모두 0"을 확인한다.

### 7. 로그인 없이 둘러보기
- 카카오 로그인이 필요해 채용 담당자나 처음 온 총무가 안을 볼 수 없었다.
- 누르면 서버가 **방문자 전용 데모 여행**(친구 3명, 후보·일정·할 일·지출이 채워진)을 만들고 그 여행의 총무로 로그인시킨다. 방문자끼리 데이터가 섞이지 않아 마음껏 눌러 봐도 된다.
- 하루 지난 데모는 다음 데모를 만들 때 지우고(무료 서버는 잠들어 타이머를 쓸 수 없어서), 하루 생성 수에 상한을 둔다. 데모 장소는 사진 대신 이모지라 Google 요금이 들지 않는다 ([Demo.kt](apps/api/src/main/kotlin/dev/kimchongmu/api/demo/Demo.kt)).

## 품질과 개발 방식

- **E2E 테스트(Playwright)**: 휴대폰 화면에서 여러 사용자를 동시에 띄워 초대 → 투표 → 실시간 반영, 할 일 맡기기, 오프라인, 손짓 충돌 등을 확인한다. PR마다 CI에서 DB·API·웹을 띄워 돌린다.
- **API 테스트**: 실제 PostgreSQL에 대고 권한·동시 편집·정산·요금 상한·요청 횟수 제한을 확인한다. 파일 저장소(R2)는 S3 가짜 서버(s3mock) 컨테이너로 확인한다.
- **웹 단위 테스트(Vitest)**: 돈(최소 단위 정수·소수 오차), 날짜(시간대·D-day), 후보 정렬, 동선 최적화, 오프라인 지출 대기열.
- **성능**: 화면별 첫 로드 JS를 빌드 통계(`.next/diagnostics/route-bundle-stats.json`)로 재고, 열 때만 필요한 서랍·달력·대화상자를 뒤로 미뤘다. 첫 화면 253KB → 225KB, 여행 화면 341KB → 299KB (gzip). 무료 서버가 잠들어도 로그인 전 첫 화면은 API를 기다리지 않는다(쿠키 힌트, 최대 80초 빈 화면 → 0.3초).
- **보안 점검**: 업로드 남용 상한, 클릭재킹·보안 헤더, 둘러보기 로그인 위조 방지, 송금 링크 주소 제한, 요청 횟수 제한. 의존성은 Dependabot이 매주 확인한다.
- **운영**: 오류 알림(Sentry, 오류가 났을 때만 불러옴·개인정보 미수집), 낮 시간 서버 깨우기(GitHub Actions).
- **PR 단위 작업**: 기능마다 브랜치 → PR → CI 통과 → 머지.
- **AI 협업**: Claude Code와 함께 개발했다. 기획·우선순위·화면 판단·비용 결정은 직접 하고, 구현은 AI와 나눠 맡았다. 대신 품질 기준을 먼저 정했다. 저장소 규칙([CLAUDE.md](CLAUDE.md): UI는 라이브러리 우선, 손짓 규칙, 색 토큰), E2E 테스트, PR마다 CI.

---

# 개발 문서

## 구조

```
apps/
  web/   Next.js 16 + TypeScript + Tailwind 4 + shadcn/ui (PWA) → Vercel
  api/   Spring Boot 3.5 + Kotlin, PostgreSQL, Flyway       → Render (Docker)
docker-compose.yml   로컬 PostgreSQL + Redis
render.yaml          Render Blueprint (API 서버 설정)
.github/workflows/   CI (web 빌드, api 테스트)
```

브라우저는 **웹 주소로만** 요청한다. 웹(Next.js)이 `/api/*`를 API 서버로 대신 전달(프록시)하므로,
로그인 쿠키가 웹 주소의 쿠키가 되어 웹과 API 주소가 달라도 로그인이 유지된다. (`apps/web/next.config.ts`의 `rewrites`)

```
브라우저 ──▶ 웹 (Vercel)  ── /api/* ──▶ API (Render) ──▶ DB (Neon)
```

## 로컬 실행

필요한 것: Node 22 + pnpm, JDK 21, Docker

```bash
# 1. DB와 Redis
docker compose up -d

# 2. API (http://localhost:8080/api/health)
cd apps/api
cp .env.local.example .env.local   # 처음 한 번, 카카오 키 채우기
./gradlew bootRun                  # Windows PowerShell: .\gradlew.bat bootRun

# 3. Web (http://localhost:3000) — /api/* 는 localhost:8080으로 프록시된다
cd apps/web
pnpm install
pnpm dev
```

웹 첫 화면 아래의 배지가 "서버 연결됨"이면 프론트와 API가 연결된 것이다.

## 환경 변수

| 위치 | 이름 | 로컬 기본값 | 배포 |
| --- | --- | --- | --- |
| api | `DATABASE_URL` | `jdbc:postgresql://localhost:5432/kimchongmu` | Neon 주소 (`jdbc:postgresql://…/neondb?sslmode=require`) |
| api | `DATABASE_USERNAME` / `DATABASE_PASSWORD` | `kimchongmu` | Neon 값 |
| api | `JWT_SECRET` | 로컬용 고정값 | **필수**. Render가 자동 생성 |
| api | `SECURE_COOKIE` | `false` | `true` (https에서만 쿠키 전송) |
| api | `WEB_BASE_URL` | `http://localhost:3000` | Vercel 주소 |
| api | `KAKAO_CLIENT_ID` / `KAKAO_CLIENT_SECRET` | `.env.local` | 카카오 앱 키 |
| api | `GOOGLE_PLACES_API_KEY` | `.env.local` (없으면 검색·추천이 꺼지고 직접 입력) | Google Cloud의 Places API (New) 키 |
| api | `KAKAO_REDIRECT_URI` | `http://localhost:3000/api/auth/kakao/callback` | `https://<Vercel 주소>/api/auth/kakao/callback` |
| api | `TEST_LOGIN` | `false` | 쓰지 않음. 로컬·자동 테스트에서만 `true` (카카오 없이 `/api/auth/test-login?name=이름`으로 로그인). 운영 설정과 함께 켜면 서버가 시작하지 않음 |
| api | `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | `.env.local` (없으면 알림이 꺼짐) | `node scripts/vapid-keys.mjs`로 한 번 만들어 넣기 |
| api | `CRON_TOKEN` | `.env.local` | 임의 문자열. GitHub 저장소 Secrets의 `CRON_TOKEN`과 같은 값 |
| api | `R2_ENDPOINT` / `R2_BUCKET` / `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` | 없음 (파일을 DB에 저장) | Cloudflare R2 버킷 정보. 넣으면 새 파일은 R2에, 예전 파일은 DB에서 그대로 읽음 |
| api | `UPLOAD_TRIP_LIMIT_MB` / `UPLOAD_TOTAL_LIMIT_MB` | `50` / `400` | 여행 하나 / DB에 저장된 파일 합계 상한 |
| api | `RATE_LIMIT_READS` / `RATE_LIMIT_WRITES` | `300` / `60` | 한 사람(사용자 또는 IP)이 1분에 부를 수 있는 읽기 / 쓰기 횟수. 넘으면 429 |
| api | `SENTRY_DSN` | 없음 (오류 알림 꺼짐) | Sentry 프로젝트(Spring)의 DSN |
| web | `API_ORIGIN` | `http://localhost:8080` | Render 주소 |
| web | `NEXT_PUBLIC_CONTACT_EMAIL` | 없음 | 개인정보 처리방침(`/privacy`)에 보일 문의 이메일 |
| web | `NEXT_PUBLIC_SENTRY_DSN` | 없음 (오류 알림 꺼짐) | Sentry 프로젝트(브라우저)의 DSN. 오류가 났을 때만 Sentry 코드를 불러옴 |
| web | `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` | Vercel 주소 (카톡 미리보기 이미지 주소에 쓰임) |

운영에서 `SECURE_COOKIE=true`인데 `JWT_SECRET`이 로컬 기본값이면 API 서버가 켜지지 않는다(로그인 토큰 위조 방지).

## 배포

1. **DB — Neon**: 프로젝트 생성(지역: AWS Singapore) → 연결 정보에서 호스트·DB 이름·사용자·비밀번호 확인
2. **API — Render**: New → Blueprint → 이 저장소 선택 → `render.yaml`대로 생성, 비밀값 입력
   - 무료 플랜은 15분 동안 요청이 없으면 잠든다. 깨어날 때 수십 초 걸리므로 실제 여행 전에는 Starter로 올릴 것
3. **Web — Vercel**: 저장소 가져오기 → Root Directory `apps/web` → 환경 변수 `API_ORIGIN`, `NEXT_PUBLIC_SITE_URL`
4. **카카오 디벨로퍼스**: 플랫폼(Web)에 Vercel 주소 등록, Redirect URI에 `https://<Vercel 주소>/api/auth/kakao/callback` 추가
5. Render의 `WEB_BASE_URL`, `WEB_ORIGINS`, `KAKAO_REDIRECT_URI`를 Vercel 주소로 채우고 다시 배포

## 실시간 반영 (SSE)

같은 여행 화면을 보고 있는 멤버들에게 후보 추가·삭제, 투표, 확정·제외가 새로고침 없이 1~2초 안에 보인다.

```
친구 브라우저 ── PUT /api/places/{id}/vote ──▶ PlaceService (트랜잭션)
                                                 │ 커밋된 뒤에만 (AFTER_COMMIT)
                                                 ▼
                                    TripEventPublisher ── 지금: 메모리 / 나중: Redis pub/sub
                                                 ▼
내 브라우저 ◀── event: place.updated ──── TripSseHub (이 서버에 붙은 SSE 연결들)
   │            data: {"placeId": 3}
   └─ GET /api/trips/{id}/places 로 목록 다시 불러오기 (TanStack Query invalidate)
```

- 쓰기는 지금처럼 REST. `GET /api/trips/{id}/events`(SSE)로는 "무엇이 바뀌었는지"만 받는다.
  이벤트: `place.created`, `place.updated`(투표·확정·제외·되돌리기), `place.deleted`. 멤버가 아니면 404, 로그인 안 하면 401.
- 서버: 25초마다 heartbeat(`: ping`), 30분이면 연결을 닫고 브라우저가 다시 연결한다. 서버를 끌 때 연결을 먼저 닫아 종료가 늦어지지 않게 한다.
- 화면(`apps/web/src/lib/useTripEvents.ts`): 연결이 열릴 때마다 목록을 한 번 다시 불러오고(끊긴 동안 놓친 변경 반영),
  끊기면 자동 재연결, 탭이 숨겨지면 연결을 닫았다가 다시 보이면 새로 연결한다.
  내가 한 동작은 화면에 먼저 반영되고(낙관적 업데이트), 같은 데이터를 다시 받아도 다시 그리지 않아 깜빡이지 않는다.
- 한계: 이벤트 전달이 메모리 구현이라 **API 서버가 한 대일 때만** 동작한다. 여러 대로 늘리면 `TripEventPublisher`의 Redis 구현이 필요하다.
  또 HTTP/1.1에서는 브라우저가 한 서버에 연결을 6개까지만 여니, 운영에서는 HTTP/2를 쓰는 앞단(로드밸런서·CDN)을 둔다.
- 앞단 압축 주의: SSE 응답에 `Cache-Control: no-store, no-transform`, `X-Accel-Buffering: no`를 붙인다.
  `no-transform`이 없으면 Next.js 프록시(`rewrites`)가 응답을 gzip으로 압축하면서 이벤트를 붙잡아, 브라우저에는 실시간으로 오지 않는다.
  브라우저는 항상 `Accept-Encoding: gzip`을 보내므로 `curl`로만 확인하면 놓치기 쉽다 → 확인할 때 `curl -H "Accept-Encoding: gzip"`.

| 설정 (api `application.yml`) | 기본값 |
| --- | --- |
| `app.realtime.heartbeat` | `25s` (프록시 유휴 연결 끊김보다 짧게) |
| `app.realtime.emitter-timeout` | `30m` |

### 브라우저 두 개로 직접 확인하기

1. 위 "로컬 실행"대로 DB·API·Web을 켠다.
2. 브라우저 A(일반 창)에서 카카오로 로그인 → 여행을 만들고 초대 링크를 복사한다.
3. 브라우저 B를 연다. **다른 사람으로** 보려면 다른 브라우저(또는 시크릿 창)에서 다른 카카오 계정으로 초대 링크에 들어간다.
   계정이 하나뿐이면 같은 계정으로 창 두 개를 열어도 된다 — 이벤트는 사람이 아니라 연결마다 간다.
4. 두 창을 나란히 놓고 같은 여행 화면(`/trips/{id}`)을 연다.
5. 확인할 것:
   - [ ] B에서 후보를 올리면 A에 1~2초 안에 나타난다
   - [ ] B에서 하트를 누르면 A의 표 수와 순위가 바뀐다. B의 하트는 깜빡이지 않는다
   - [ ] A(총무)가 확정·후보에서 빼기·다시 후보로·지우기를 하면 B에 바로 반영된다
   - [ ] B 탭을 다른 탭으로 바꿔 둔 사이 A에서 바꾸고, B로 돌아오면 바로 최신 상태가 된다
   - [ ] API를 껐다 켜면(`Ctrl+C` → `./gradlew bootRun`) 몇 초 안에 다시 연결되고, 그 뒤의 변경도 반영된다
6. 연결 상태는 개발자 도구 → Network → `events` 요청(Type `eventsource`)의 EventStream 탭에서 이벤트가 오는 것을 볼 수 있다.

터미널에서 이벤트만 보고 싶으면, 개발자 도구 → Application → Cookies에서 `kc_session` 값을 복사해:

```bash
curl -N -H "Cookie: kc_session=<복사한 값>" http://localhost:8080/api/trips/<여행 id>/events
```

## 일정

확정된 장소를 날짜별로 배치하고, 순서·날짜·시간·메모를 여럿이 함께 고친다. (`/trips/{id}/itinerary`, 하단 "일정" 탭)

| API | 설명 |
| --- | --- |
| `GET/POST /api/trips/{id}/itinerary` | 일정 전체(날짜·순서대로) / 추가(그날 맨 뒤). 확정된 장소만, 한 번만. 직접 적는 일정은 `title` |
| `PUT /api/itinerary/{id}/position` | 옮기기 `{version, dayDate, afterItemId}` → 일정 전체 |
| `PUT /api/itinerary/{id}` | 시간·메모·(직접 적은 일정의) 이름 `{version, startTime, memo, title}` |
| `DELETE /api/itinerary/{id}` | 일정에서 빼기 (장소는 확정 상태로 남음) |
| `PUT /api/trips/{id}/dates` | 총무: 여행 날짜 정하기·바꾸기. 줄인 기간 밖에 일정이 있으면 409 |

동시 편집을 이렇게 다룬다.

- **"몇 번째"가 아니라 "누구 다음"(`afterItemId`)으로 옮긴다.** 그사이 다른 사람이 항목을 넣어도 의도한 자리에 들어간다.
- **낙관적 잠금:** 항목마다 `version`이 있고, 내가 본 version과 다르면 409. 화면은 최신 일정을 다시 불러온다.
  편집 서랍에서 409가 나면 내가 고친 칸만 남기고 나머지는 최신 값으로 바꿔, 다른 사람이 쓴 내용을 모르고 지우지 않는다.
- **순서 다시 매기기는 여행마다 하나씩:** 추가·옮기기·확정 해제는 여행 행을 잠근다(`SELECT … FOR UPDATE`).
  잠금 없이 동시에 옮기면 PostgreSQL deadlock으로 500이 나는 것을 `ItineraryFlowTest`로 확인했다.
- 확정을 풀면(후보로·제외) 그 장소는 일정에서도 빠진다.

### 브라우저 두 개로 일정 확인하기

위 "브라우저 두 개로 직접 확인하기"처럼 두 창에서 같은 여행을 열고, 아래 "일정" 탭으로 간다.
날짜 없이 만든 여행이면 총무 창에서 먼저 기간을 정한다. 후보·투표 탭에서 장소를 2~3개 확정해 둔다.

- [ ] A에서 "일정에 넣을 곳"의 장소를 "날짜 고르기"로 넣으면 B에 나타나고, B의 "일정에 넣을 곳"에서 빠진다
- [ ] B에서 손잡이(⋮⋮)를 끌어 순서·날짜를 바꾸면 A에 반영된다. 놓은 카드가 제자리로 튀었다 돌아오지 않는다
- [ ] 휴대폰(또는 개발자 도구의 모바일 화면)에서 카드 위를 밀면 스크롤되고, 손잡이를 잡아야만 끌린다
- [ ] 카드를 눌러 시간·메모를 저장하면 상대 창에 반영된다
- [ ] A가 카드를 열어 둔 사이 B가 같은 카드의 메모를 바꾸고, A가 시간만 바꿔 저장하면 "다른 사람이 먼저 고쳤어요"가 뜬다.
      다시 저장하면 A의 시간과 B의 메모가 둘 다 남는다
- [ ] 키보드: 손잡이에 Tab으로 가서 스페이스 → ↑/↓ → 스페이스로 옮길 수 있다
- [ ] 후보·투표 탭에서 확정을 풀면 그 장소가 일정에서도 빠진다

## 예약·할 일

항공·숙소·티켓·기타 할 일을 누가 언제까지 할지 정하고, 끝나면 체크한다. (`/trips/{id}/bookings`, 하단 "예약·할 일" 탭)

| API | 설명 |
| --- | --- |
| `GET/POST /api/trips/{id}/bookings` | 목록(남은 것 → 마감일 가까운 순 → 마감일 없음, 완료는 아래) / 만들기 |
| `PUT /api/bookings/{id}` | 고치기. 모든 칸을 보낸다(빈 칸 = 지우기) `{title, type, assigneeId, dueDate, memo}` |
| `PUT /api/bookings/{id}/status` | 완료 `{"status":"booked"}`·되돌리기 `{"status":"todo"}`. 같은 요청을 여러 번 보내도 결과가 같다 |
| `DELETE /api/bookings/{id}` | 만든 사람이나 총무만 |

- 멤버면 누구나 보고·만들고·고치고·체크한다. 친구끼리 대신 체크해 주는 일이 흔해서 담당자만으로 막지 않았다.
- 담당자는 그 여행의 멤버여야 한다(400). 멤버가 아니면 404, 다른 API와 같은 규칙.
- 바뀌면 `booking.created/updated/deleted` 이벤트로 같은 여행을 보는 멤버 화면이 다시 불러온다.
- 화면: 위에 진행 막대(몇 개 남았는지, 마감 지난 것 몇 개) → 내가 맡은 일 → 다른 남은 일 → 완료. 체크는 낙관적 업데이트.

### 바우처 파일

| API | 설명 |
| --- | --- |
| `POST /api/bookings/{id}/attachments` | 올리기 (multipart `file`). 사진(JPG·PNG·WEBP·HEIC)·PDF, 5MB, 예약당 10개 |
| `GET /api/attachments/{id}` | 보기 (멤버만). `nosniff`, `Content-Security-Policy: sandbox`, `Cache-Control: private` |
| `DELETE /api/attachments/{id}` | 올린 사람·총무만 |

- 파일 종류는 사용자가 보낸 Content-Type이 아니라 파일 앞부분(매직 넘버)으로 판단한다.
- 파일 내용은 `FileStorage` 인터페이스 뒤에 둔다. 기본은 DB(`stored_files`, V4), `R2_ENDPOINT` 등을 넣으면 Cloudflare R2(`R2FileStorage`). R2로 바꿔도 예전 파일은 DB에서 그대로 읽어서 옮기는 작업이 없다.
- 남용 막기(`UploadGuard`): 둘러보기 사용자는 올릴 수 없고, 여행당 50MB·DB 전체 400MB까지.
- 웹은 올리기 전에 사진을 줄인다(긴 쪽 1600px JPEG, 4MB 제한).

## 정산

여러 통화로 쓴 지출을 여행의 기준 통화로 바꿔, 누가 누구에게 얼마 보내면 끝나는지 계산한다. (하단 "정산" 탭)

| API | 설명 |
| --- | --- |
| `GET/POST /api/trips/{id}/expenses` | 지출 목록·기록 `{title, amount, currency, rateToBase, payerId, participantIds}` |
| `DELETE /api/expenses/{id}` | 기록한 사람·낸 사람·총무만 |
| `GET /api/trips/{id}/settlement` | 사람별 낸 돈·몫·차액과 송금 목록 |
| `PUT /api/me/payment-link` | 내 송금 링크 `{link}` (토스 `toss.me`·카카오페이 `qr.kakaopay.com`만, 비우면 지우기). 송금 목록의 `toPaymentLink`로 나간다 |
| `GET /api/exchange-rates?from=&to=` | 지금 환율(Frankfurter·유럽중앙은행 기준, 6시간 캐시). 없는 통화(TWD·VND 등)는 404 → 직접 입력 |

- 금액은 통화의 최소 단위 정수(KRW 0자리, HKD 2자리 …)로 다룬다. 소수 오차를 피하기 위해서다.
- 지출할 때의 환율을 `rate_to_base`에 저장해, 나중에 환율이 바뀌어도 정산 결과가 그대로다.
- 똑같이 나누기·비율 나누기는 가장 큰 나머지 방식이라 합이 언제나 정확하다.
- 송금: 가장 많이 받을 사람과 가장 많이 낼 사람을 짝지어 갚는다 → 최대 (사람 수 − 1)번. `SettlementTest`가 무작위 200회로 "차액 합 0, 송금 후 모두 0"을 확인한다.
- 바로 송금: 받을 사람이 송금 링크(토스·카카오페이)를 넣어 두면, 보낼 사람 화면에 "○○님에게 송금하기"가 생긴다. 누르면 금액을 복사하고 그 링크를 연다. 계좌번호는 받지 않고, 다른 주소는 피싱에 쓰일 수 있어 거절한다.

## 당일 모드

여행 중 한 손으로 보는 화면. (하단 "당일" 탭)

- 오늘(여행 기간이 아니면 가장 가까운 여행 날)의 일정을 시간 순서로, 지금 시각 기준 "지금"·"다음" 일정을 강조한다.
- 장소마다 지도 열기, **현지어 주소를 화면 가득 크게**(택시 기사에게 보여주기). 현지어 주소는 후보를 올릴 때 적는다.
- 예약에 올린 바우처를 한곳에 모아 바로 연다.

## 한눈에 보기 (총무 대시보드)

여행 첫 화면 위쪽 카드: 여행까지 D-day, 투표 중인 후보, 일정에 안 넣은 확정 장소, 남은 할 일(마감 지남 강조), 내가 받을 돈·낼 돈. 각 줄을 누르면 그 탭으로 간다.

## 장소 검색·추천·지도

- **목적지·장소 검색**: Google Places API (New). 키는 서버에만 두고 브라우저는 `/api/geo/*`로 묻는다. 입력 중 추천과 마지막 선택을 한 세션으로 묶어 추천 요금이 붙지 않게 하고, 상세는 꼭 필요한 필드만 요청한다(무료 한도 안). 같은 장소 상세·추천은 서버에서 하루 캐시.
- 목적지를 고르면 좌표·나라가 저장되고, 그 나라 통화가 지출 기록의 기본 통화가 된다. 장소를 고르면 한국어 주소 + 현지어 주소(택시 기사용)·지도 링크·분류가 자동으로 채워진다.
- **추천**: 목적지 근처 "가볼 만한 곳"을 보여주고 "+ 후보로"로 바로 올린다.
- **지도**: MapLibre + OpenFreeMap (키·사용량 제한 없음, 전 세계). 지도를 펼칠 때만 불러온다. 지도 글자는 한국어 이름이 있으면 한국어로.
- **지도에서 찾기** (`/trips/{id}/explore`): 검색하면 지도 가운데 근처 결과(최대 15곳)가 번호 핀으로 찍히고, 누르면 바로 후보로 올린다. 지도의 가게·명소 이름을 눌러도 그곳을 찾는다. 지도를 옮기면 "이 지역에서 다시 검색". 서버 `GET /api/geo/search` (같은 검색어·같은 동네는 하루 캐시).
- **동선 지도** (일정 탭 → 동선 지도, 또는 날짜 칸의 "동선"): 그날 일정을 번호 핀 + 점선으로 잇고 구간별 직선 거리·도보 시간(2.5km 넘으면 "교통수단 추천")을 보여준다. "구글 지도로 길찾기"는 Google Maps URL(키·요금 없음)로 실제 길·대중교통을 연다. 지그재그 순서면 더 짧은 순서를 제안하고(첫 장소 고정, 가까운 곳부터 + 2-opt) 누르면 그 순서로 바꾼다.
- **통화**: 브라우저가 아는 모든 통화(약 160개)를 "자주 쓰는 통화"와 "모든 통화"로 나눠 보여준다.

## 준비물

예약·할 일 탭 위쪽에서 "준비물"로 바꾼다.
- **공용 준비물**: 어댑터·상비약처럼 한 명만 챙기면 되는 것. 누구나 체크하고, 챙긴 사람 이름이 보인다. 바뀌면 실시간 반영.
- **내 준비물**: 여권·충전기처럼 각자 챙기는 것. 나만 보인다(다른 사람에게는 없는 것처럼 404).
- 비어 있으면 "추천 준비물 넣기"로 흔한 것들을 한 번에 넣는다(두 번 눌러도 한 벌만).

## 오프라인 (인터넷 없이 열기)

해외에서 데이터가 끊겨도 당일 모드·바우처가 열리게 서비스 워커(`apps/web/public/sw.js`)를 쓴다. 배포(프로덕션)에서만 켜진다.

- 여행을 열면 뒤에서 다섯 탭 화면 + 데이터 + 바우처 파일을 휴대폰에 저장한다. 당일 모드에 "인터넷 없이도 열려요 · 저장 시각"이 보인다.
- 화면·데이터는 네트워크 우선: 연결되면 늘 새로 받고, 연결이 없거나 4초 넘게 응답이 없으면 저장본을 보여준다.
- 연결이 끊기면 위쪽에 안내 띠가 뜬다. 저장 안 된 화면은 "연결 없음" 안내 화면.
- 로그아웃하거나 로그인이 풀리면(401) 저장한 화면·데이터를 지운다.
- 인터넷이 끊긴 채 기록한 **지출**은 휴대폰(localStorage)에 모아 두고 "보내기 대기"로 보여 준다. 연결이 돌아오면 자동으로 보낸다(`lib/pendingExpenses.ts`). 서버가 거절하면 버리고 알린다.
- 확인: `pnpm build && pnpm start` 후 여행을 열고, 서버를 끄고(또는 비행기 모드) 당일 모드를 연다.

## 알림 (웹 푸시)

- **바로 가는 알림**: 누가 나에게 할 일을 맡기면 "○○님이 '호텔 예약'을 맡겼어요".
- **아침 9시 알림**: 담당자에게 오늘·내일 마감이거나 마감 지난 할 일, 총무에게 출발 1주일 안인데 안 끝난 예약(예약 누락). 같은 날 두 번 돌아도 한 번만 간다.
- 서버(Render 무료)는 쉬면 잠들어 타이머가 돌지 않으므로 GitHub Actions(`.github/workflows/daily-reminders.yml`)가 매일 아침 `POST /api/internal/daily-reminders`를 부른다(`X-Cron-Token` 필요, 틀리면 404).
- 구독 주소는 브라우저 회사의 공식 푸시 서버(구글·애플·모질라·마이크로소프트)만 받는다. 아무 주소나 받으면 서버가 그 주소로 요청을 보내게 되어 악용될 수 있다(SSRF).
- 아이폰은 Safari에서 "홈 화면에 추가"한 뒤 그 앱에서 켤 수 있다(iOS 16.4+). 화면이 안내한다.

켜는 법 (한 번만)
1. `node scripts/vapid-keys.mjs` → 나온 두 줄을 Render api 서비스 Environment에 넣는다.
2. 임의 문자열 하나를 Render `CRON_TOKEN`과 GitHub 저장소 Secrets `CRON_TOKEN`에 같이 넣고, Secrets `API_URL`에 Render 주소를 넣는다.

## 자동 화면 테스트 (Playwright)

실제 브라우저(휴대폰 크기)로 사용자처럼 눌러 본다. PR마다 CI(`e2e` 작업)에서 돈다.
- 여행 만들기 → 초대 링크로 참여 → 친구가 올린 후보가 새로고침 없이 보이고 투표
- 할 일 맡기기 → 담당자가 완료, 공용 준비물 실시간 공유, 개인 준비물은 본인만
- 여행을 한 번 연 뒤 인터넷을 끊어도 당일 모드가 열림

로컬 실행 (오프라인 테스트 때문에 프로덕션 빌드에 대고 돈다)
```bash
cd apps/api && TEST_LOGIN=true WEB_ORIGINS=http://localhost:3100 ./gradlew bootRun
cd apps/web && pnpm build && pnpm start -p 3100
cd apps/web && pnpm e2e
```

## 디자인 토큰

`apps/web/src/app/globals.css`에서 원시 팔레트와 의미 토큰(`--primary`, `--text-muted` 등)을 나눠 관리한다. 컴포넌트는 의미 토큰만 쓰고, 다크 모드는 의미 토큰 값만 바꾼다. shadcn/ui가 쓰는 색 이름(`--background`, `--muted` 등)도 이 토큰에 연결돼 있다.
