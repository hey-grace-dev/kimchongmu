# 김총무

카톡 링크 하나로 친구들이 들어와 여행 장소를 투표하고, 총무가 예약·할 일·정산을 한눈에 챙기는 단체 여행 웹앱.

- 기획서: [Claude 문서](https://claude.ai/artifact/AV84emvACpwD7PMA9zFLCe)
- 상태: 1~2주차 — 프로젝트 세팅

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
gradle wrapper --gradle-version 8.14.3   # 처음 한 번, 이후로는 ./gradlew 사용
./gradlew bootRun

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

## 디자인 토큰

`apps/web/src/app/globals.css`에서 원시 팔레트와 의미 토큰(`--primary`, `--text-muted` 등)을 나눠 관리한다. 컴포넌트는 의미 토큰만 쓰고, 다크 모드는 의미 토큰 값만 바꾼다.
