"use client";

import { useEffect, useState } from "react";
import { XIcon } from "lucide-react";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";

const steps = [
  { title: "가고 싶은 곳 올리기", body: "친구들이 장소를 올리고 투표해요." },
  { title: "일정 짜기", body: "확정한 곳을 날짜별로 정리해요." },
  { title: "예약 나눠 맡기", body: "누가 무엇을 예약할지 정해요." },
  { title: "정산하기", body: "쓴 돈을 적으면 보낼 돈을 계산해 줘요." },
];

/** "다시 보지 않기"를 누르면 이 기기에 계속 기억한다 */
const HIDDEN_KEY = "kimchongmu:guide-hidden";
/** "닫기"만 누르면 이번 방문(브라우저 탭을 닫기 전)까지만 다시 안 띄운다 */
const CLOSED_KEY = "kimchongmu:guide-closed";

/**
 * 김총무 사용법 (1~4단계). 화면 아래에서 올라오는 서랍.
 * 오른쪽 위 X, 바깥(어두운 곳) 누르기, 손잡이를 아래로 끌기 중 무엇으로든 닫힌다.
 * - 처음 들어오면 저절로 한 번 뜬다.
 * - "다시 보지 않기": 이 기기에서는 다시 저절로 뜨지 않는다. "닫기": 이번 방문 동안만 안 뜬다.
 * - 첫 화면 아래의 "김총무 사용법" 버튼으로 언제든 다시 볼 수 있다.
 */
export function HowToGuide() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(HIDDEN_KEY) || sessionStorage.getItem(CLOSED_KEY)) return;
    } catch {
      // 저장소를 못 쓰는 브라우저(일부 인앱 브라우저의 비공개 모드)에서는 그냥 띄운다
    }
    // 화면이 다 그려진 뒤에 띄운다 (서버에서 그린 화면과 어긋나지 않게)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpen(true);
  }, []);

  function close(forever: boolean) {
    try {
      if (forever) localStorage.setItem(HIDDEN_KEY, "1");
      sessionStorage.setItem(CLOSED_KEY, "1");
    } catch {
      // 저장 못 해도 지금은 닫는다
    }
    setOpen(false);
  }

  return (
    <Drawer showSwipeHandle open={open} onOpenChange={(next) => (next ? setOpen(true) : close(false))}>
      <DrawerTrigger className="text-xs text-muted-foreground underline">김총무 사용법</DrawerTrigger>
      <DrawerContent>
        <div className="relative mx-auto w-full max-w-md">
          <DrawerClose
            aria-label="닫기"
            className="absolute top-1 right-3 flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
          >
            <XIcon className="size-5" />
          </DrawerClose>
          <DrawerHeader>
            <DrawerTitle className="px-10 text-lg font-bold">김총무는 이렇게 써요</DrawerTitle>
            <DrawerDescription>카톡 링크 하나로 친구들이 들어와요. 앱 설치는 필요 없어요.</DrawerDescription>
          </DrawerHeader>

          <ol className="flex flex-col gap-3 p-4">
            {steps.map((s, i) => (
              <li key={s.title} className="flex gap-3">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-bold text-primary">
                  {i + 1}
                </span>
                <div>
                  <p className="font-semibold">{s.title}</p>
                  <p className="text-sm text-text-muted">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>

          {/* 아이폰 아래 홈 막대에 버튼이 가리지 않게 안전 영역만큼 띄운다 */}
          <DrawerFooter className="items-center pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={() => close(true)}
              className="px-2 py-1 text-sm text-muted-foreground underline underline-offset-4"
            >
              다시 보지 않기
            </button>
          </DrawerFooter>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
