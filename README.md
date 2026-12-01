# 김총무

카톡 링크 하나로 친구들이 들어와 여행 장소를 투표하고, 총무가 예약·할 일·정산을 한눈에 챙기는 단체 여행 웹앱.

- 기획서: [Claude 문서](https://claude.ai/artifact/AV84emvACpwD7PMA9zFLCe)
- 상태: 카카오 로그인, 여행·초대 링크, 후보·투표까지. 첫 배포 준비 중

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

## 디자인 토큰

`apps/web/src/app/globals.css`에서 원시 팔레트와 의미 토큰(`--primary`, `--text-muted` 등)을 나눠 관리한다. 컴포넌트는 의미 토큰만 쓰고, 다크 모드는 의미 토큰 값만 바꾼다. shadcn/ui가 쓰는 색 이름(`--background`, `--muted` 등)도 이 토큰에 연결돼 있다.
