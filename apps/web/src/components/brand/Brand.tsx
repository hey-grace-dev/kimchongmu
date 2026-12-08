import Image from "next/image";
import { cn } from "@/lib/utils";
import character from "@/assets/brand/character.png";
import characterWhite from "@/assets/brand/character-white.png";
import wordmark from "@/assets/brand/wordmark.png";

/**
 * 김총무 글자 로고 (KimChongMu).
 * 지금은 밝은 화면용 로고 하나만 쓴다. 어두운 화면용 로고는 따로 받으면 그때 바꿔 끼운다.
 * 키는 className의 h-*로 정한다. 너비는 비율대로 따라온다.
 */
export function Wordmark({ className, priority }: { className?: string; priority?: boolean }) {
  return (
    <span className={cn("inline-flex h-7", className)}>
      <Image src={wordmark} alt="김총무" priority={priority} className="h-full w-auto" />
    </span>
  );
}

/**
 * 깃발 들고 가방 끄는 김총무 캐릭터. 꾸밈용이라 기본은 화면 읽기 프로그램이 건너뛴다(alt="").
 * onDark: 남색 같은 어두운 바탕용. 남색 선을 흰 선으로 바꾸고 흰 몸통은 투명하게 뺀 그림(character-white.png)을 쓴다.
 */
export function Character({
  className,
  alt = "",
  priority,
  onDark,
}: {
  className?: string;
  alt?: string;
  priority?: boolean;
  onDark?: boolean;
}) {
  return <Image src={onDark ? characterWhite : character} alt={alt} priority={priority} className={cn("h-auto w-24", className)} />;
}
