# 김총무

카톡 링크 하나로 친구들이 들어와 여행 장소를 투표하고, 총무가 예약·할 일·정산을 한눈에 챙기는 단체 여행 웹앱.

- 기획서: [Claude 문서](https://claude.ai/artifact/AV84emvACpwD7PMA9zFLCe)
- 상태: 9주차 — 예약·할 일
  - 완료: 프로젝트 세팅(1~2주차), 카카오 로그인·여행 만들기·초대 링크(3~4주차), 후보 등록·투표·총무 확정(5주차), 여행 화면 실시간 반영(6~7주차), 날짜별 일정(8주차), 첫 배포(Vercel + Render + Neon), 예약·할 일(9주차)
  - 배포 주소: https://kimchongmu-ten.vercel.app
  - 다음: 바우처 파일 올리기(저장소 선택 필요), 당일 모드·정산(10주차)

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
| api | `KAKAO_REDIRECT_URI` | `http://localhost:3000/api/auth/kakao/callback` | `https://<Vercel 주소>/api/auth/kakao/callback` |
| web | `API_ORIGIN` | `http://localhost:8080` | Render 주소 |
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
- 바우처 파일 올리기(`attachments` 테이블)는 파일 저장소(S3·R2 등)를 정한 뒤 붙인다.

## 디자인 토큰

`apps/web/src/app/globals.css`에서 원시 팔레트와 의미 토큰(`--primary`, `--text-muted` 등)을 나눠 관리한다. 컴포넌트는 의미 토큰만 쓰고, 다크 모드는 의미 토큰 값만 바꾼다. shadcn/ui가 쓰는 색 이름(`--background`, `--muted` 등)도 이 토큰에 연결돼 있다.
