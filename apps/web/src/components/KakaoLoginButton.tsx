import { kakaoLoginUrl } from "@/lib/api";

/**
 * 카카오 로그인 버튼.
 * 버튼이 아니라 링크(<a>)인 이유: 로그인은 fetch가 아니라 페이지 이동이어야
 * 카카오 로그인 화면으로 넘어갔다가 돌아올 수 있다.
 * 색상(#FEE500 배경, 85% 검정 글자)은 카카오 로그인 버튼 디자인 가이드를 따른다.
 */
export function KakaoLoginButton({ next = "/" }: { next?: string }) {
  return (
    <a
      href={kakaoLoginUrl(next)}
      className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-md bg-[#FEE500] px-5 text-base font-semibold text-black/85 transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="currentColor">
        <path d="M12 3C6.48 3 2 6.5 2 10.8c0 2.78 1.86 5.22 4.66 6.6-.15.52-.97 3.35-1 3.57 0 0-.02.17.09.23.11.06.24.01.24.01.31-.04 3.6-2.36 4.17-2.76.6.08 1.21.13 1.84.13 5.52 0 10-3.5 10-7.8S17.52 3 12 3Z" />
      </svg>
      카카오로 시작하기
    </a>
  );
}
