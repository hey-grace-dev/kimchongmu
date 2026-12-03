"use client";

import { useEffect, useState } from "react";
import { CalendarDaysIcon, ClipboardCheckIcon, HeartIcon, WalletIcon, XIcon } from "lucide-react";
import { Character } from "@/components/brand/Brand";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";

// 아이콘은 여행 화면 아래 탭(후보·일정·예약·정산)과 같은 것을 써서, 들어가서도 바로 알아보게 한다
const steps = [
  { icon: HeartIcon, title: "가고 싶은 곳 올리기", body: "친구들이 장소를 올리고 투표해요." },
  { icon: CalendarDaysIcon, title: "일정 짜기", body: "확정한 곳을 날짜별로 정리해요." },
  { icon: ClipboardCheckIcon, title: "예약 나눠 맡기", body: "누가 무엇을 예약할지 정해요." },
  { icon: WalletIcon, title: "정산하기", body: "쓴 돈을 적으면 보낼 돈을 계산해 줘요." },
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
        {/*
          여백·글자 크기 기준 (Apple HIG 온보딩: 짧고 즐겁게 / 토스 톤: 한 화면에 강조는 하나)
          - 좌우 24px, 덩어리 사이 28~32px, 단계 사이 20px
          - 제목 24px 굵게, 설명 15px, 단계 제목 16px·설명 14px
          - 위에 캐릭터를 크게 둬서 첫인상을 준다
        */}
        <div className="relative mx-auto w-full max-w-md px-6 pt-2 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          <DrawerClose
            aria-label="닫기"
            className="absolute top-0 right-4 flex size-10 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
          >
            <XIcon className="size-6" />
          </DrawerClose>

          <div className="flex flex-col items-center text-center">
            <div className="flex size-32 items-center justify-center rounded-full bg-primary-soft">
              <Character className="w-24" />
            </div>
            <DrawerTitle className="mt-5 text-2xl leading-snug font-bold tracking-tight text-foreground">
              여행 준비, 김총무가
              <br />
              같이 챙길게요
            </DrawerTitle>
            <DrawerDescription className="mt-2 text-[15px] leading-relaxed break-keep text-text-muted">
              카톡 링크 하나로 친구들이 들어와요.
              <br />
              앱 설치는 필요 없어요.
            </DrawerDescription>
          </div>

          <ol className="mt-8 flex flex-col gap-5">
            {steps.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex items-center gap-4">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary">
                  <Icon className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-base font-semibold">{title}</p>
                  <p className="mt-0.5 text-sm text-text-muted">{body}</p>
                </div>
              </li>
            ))}
          </ol>

          <div className="mt-8 flex justify-center">
            <button
              type="button"
              onClick={() => close(true)}
              className="px-3 py-2 text-sm text-muted-foreground underline underline-offset-4"
            >
              다시 보지 않기
            </button>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
