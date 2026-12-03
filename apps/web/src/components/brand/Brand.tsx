import Image from "next/image";
import { cn } from "@/lib/utils";
import character from "@/assets/brand/character.png";
import wordmark from "@/assets/brand/wordmark.png";
import wordmarkDark from "@/assets/brand/wordmark-dark.png";

/**
 * 김총무 글자 로고 (KimChongMu).
 * 어두운 화면에서는 남색 글자가 안 보이니 색을 맞바꾼 그림으로 바꿔 보여준다(휴대폰 설정을 따름).
 * 키는 className의 h-*로 정한다. 너비는 비율대로 따라온다.
 */
export function Wordmark({ className, priority }: { className?: string; priority?: boolean }) {
  return (
    <span className={cn("inline-flex h-7", className)}>
      <Image src={wordmark} alt="김총무" priority={priority} className="h-full w-auto dark:hidden" />
      <Image src={wordmarkDark} alt="김총무" priority={priority} className="hidden h-full w-auto dark:block" />
    </span>
  );
}

/**
 * 깃발 들고 가방 끄는 김총무 캐릭터. 꾸밈용이라 기본은 화면 읽기 프로그램이 건너뛴다(alt="").
 * 어두운 화면에서는 남색 테두리가 바탕에 묻히니, 연한 빛 테두리(drop-shadow)를 둘러 모양이 보이게 한다.
 */
export function Character({ className, alt = "", priority }: { className?: string; alt?: string; priority?: boolean }) {
  return (
    <Image
      src={character}
      alt={alt}
      priority={priority}
      className={cn(
        "h-auto w-24 dark:[filter:drop-shadow(0_0_1px_#cdd6f3)_drop-shadow(0_0_1px_#cdd6f3)]",
        className,
      )}
    />
  );
}
