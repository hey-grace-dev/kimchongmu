/**
 * cn("px-2", cond && "px-4") → "px-4"
 * 여러 클래스 이름을 합치고, Tailwind 클래스끼리 겹치면 뒤의 것을 남긴다.
 * shadcn/ui가 공식으로 만든 "cn" 패키지를 그대로 내보낸다. (예전 clsx + tailwind-merge 조합을 대체)
 */
export { cn } from "cn";
