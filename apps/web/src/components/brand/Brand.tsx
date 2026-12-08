import Image from "next/image";
import { cn } from "@/lib/utils";
import character from "@/assets/brand/character.png";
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
 * 어두운 화면에서는 남색 테두리가 바탕에 묻히니, 연한 빛 테두리(drop-shadow)를 둘러 모양이 보이게 한다.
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
  /**
   * 남색처럼 어두운 바탕 위에 올릴 때. 남색 테두리가 바탕에 묻혀 흰 덩어리처럼 보이지 않게
   * 바깥에 흰 테두리를 한 겹 더 둘러 스티커처럼 보이게 한다 (상하좌우·대각선 그림자를 겹쳐 만든 또렷한 테두리).
   */
  onDark?: boolean;
}) {
  return (
    <Image
      src={character}
      alt={alt}
      priority={priority}
      className={cn(
        "h-auto w-24",
        onDark
          ? "[filter:drop-shadow(2px_0_0_#fff)_drop-shadow(-2px_0_0_#fff)_drop-shadow(0_2px_0_#fff)_drop-shadow(0_-2px_0_#fff)_drop-shadow(0_6px_10px_rgb(0_0_0/0.25))]"
          : "dark:[filter:drop-shadow(0_0_1px_#cdd6f3)_drop-shadow(0_0_1px_#cdd6f3)]",
        className,
      )}
    />
  );
}
