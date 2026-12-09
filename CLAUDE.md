# 김총무 개발 규칙

## UI: 라이브러리 우선

화면을 만들 때는 아래 순서로 고른다. 직접 만드는 것은 마지막이다.

1. **shadcn/ui** (`apps/web/src/components/ui`, 스타일 `base-nova`, Base UI 기반)
   - 필요한 컴포넌트가 아직 없으면 먼저 추가한다: `corepack pnpm exec shadcn add <이름>` (apps/web에서)
   - 지금 쓰는 것: button, badge, input, label, native-select, avatar, calendar, drawer, dropdown-menu, popover, skeleton, sonner, spinner, tabs, carousel, progress
   - 이미 있는 파일(button 등)을 덮어쓰지 않는다. 덮어쓰기 질문에는 "아니요"
2. **검증된 라이브러리**: shadcn에 없으면 많이 쓰이는 라이브러리를 쓴다.
   - 예: 지도 MapLibre, 끌어서 옮기기 dnd-kit, 슬라이드 embla(shadcn carousel), 손짓 react-swipeable, 서버 데이터 TanStack Query
3. **직접 만들기**: 위 둘로 안 될 때만. 만들면 `src/components`에 두고 다른 화면에서도 쓴다 (예: SwipeRow, useTabSwipe).

색·여백은 `globals.css`의 변수(primary, primary-soft, point, muted …)를 쓰고, 화면마다 색을 새로 만들지 않는다.

## 손짓(제스처) 규칙

한 자리에서 손짓이 겹치지 않게 한다.
- 밀어서 넘기기는 화면 안의 탭(목록/지도, 예약·할 일/준비물, 날짜 탭 등)에만 쓴다. 아래 탭 메뉴(후보·투표/일정/예약·할 일/정산)는 눌러서만 옮기고, 화면을 밀어서 넘기지 않는다.
- 탭 밀어 넘기기(`useTabSwipe`)는 지도, 밀기 카드(`data-swipe-row`), 슬라이드, 가로 스크롤 줄, 입력칸에서 시작한 손짓은 무시한다.
- 따로 막을 곳은 `data-no-tab-swipe`를 붙인다.

## 그 밖

- 다크 모드는 쓰지 않는다 (휴대폰이 어두운 모드여도 밝은 화면). `dark:` 스타일은 .dark 클래스에만 걸리게 막아 두었다.
- 사용자에게 보이는 글, 코드 주석, 커밋 메시지는 한국어로 쓴다.
- 테스트: API `./gradlew test`, 웹 `corepack pnpm lint`, `tsc --noEmit`, 단위 `corepack pnpm test`(Vitest, `src/**/*.test.ts`), E2E는 배포 빌드(3100)로 `corepack pnpm e2e`.
- Next.js 예약 파일 이름(`route.ts`, `page.tsx`, `layout.tsx` …)을 화면 폴더 안의 일반 파일 이름으로 쓰지 않는다.
