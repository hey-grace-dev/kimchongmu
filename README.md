# 김총무

카톡 링크 하나로 친구들이 들어와 여행 장소를 투표하고, 총무가 예약·할 일·정산을 한눈에 챙기는 단체 여행 웹앱.

- 기획서: [Claude 문서](https://claude.ai/artifact/AV84emvACpwD7PMA9zFLCe)
- 상태: 6~7주차 — 실시간 반영
  - 완료: 프로젝트 세팅(1~2주차), 카카오 로그인·여행 만들기·초대 링크(3~4주차), 후보 등록·투표·총무 확정(5주차), 여행 화면 실시간 반영(6~7주차)
  - 다음: 예약·할 일·정산

## 구조

```
apps/
  web/   Next.js 16 + TypeScript + Tailwind 4 (PWA)
  api/   Spring Boot 3.5 + Kotlin, PostgreSQL, Flyway
docker-compose.yml   로컬 PostgreSQL + Redis
.github/workflows/   CI (web 빌드, api 테스트)
```

## 로컬 실행

필요한 것: Node 22 + pnpm, JDK 21, Docker

```bash
# 1. DB와 Redis
docker compose up -d

# 2. API (http://localhost:8080/api/health)
cd apps/api
./gradlew bootRun        # Windows PowerShell: .\gradlew.bat bootRun

# 3. Web (http://localhost:3000)
cd apps/web
pnpm install
pnpm dev
```

웹 첫 화면 아래의 배지가 "서버 연결됨"이면 프론트와 API가 연결된 것이다.

## 환경 변수

| 위치 | 이름 | 기본값 |
| --- | --- | --- |
| api | `DATABASE_URL` | `jdbc:postgresql://localhost:5432/kimchongmu` |
| api | `DATABASE_USERNAME` / `DATABASE_PASSWORD` | `kimchongmu` |
| api | `WEB_ORIGINS` | `http://localhost:3000` (쉼표로 여러 개) |
| web | `NEXT_PUBLIC_API_BASE_URL` | `http://localhost:8080` |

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

## 디자인 토큰

`apps/web/src/app/globals.css`에서 원시 팔레트와 의미 토큰(`--primary`, `--text-muted` 등)을 나눠 관리한다. 컴포넌트는 의미 토큰만 쓰고, 다크 모드는 의미 토큰 값만 바꾼다.
