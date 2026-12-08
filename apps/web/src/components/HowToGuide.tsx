"use client";

import { useEffect, useState } from "react";
import { CalendarDaysIcon, ClipboardCheckIcon, MapPinIcon, WalletIcon, XIcon } from "lucide-react";
import { Character } from "@/components/brand/Brand";
import { NotificationToggle } from "@/components/NotificationToggle";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";

// 아이콘은 여행 화면 아래 탭(장소·일정·할 일·정산)과 같은 것을 써서, 들어가서도 바로 알아보게 한다
// 설명은 휴대폰에서 한 줄에 들어가게 짧게
const steps = [
  { icon: MapPinIcon, title: "가고 싶은 곳 올리기", body: "친구들과 장소를 올리고 투표해요." },
  { icon: CalendarDaysIcon, title: "일정 짜기", body: "확정한 곳을 날짜별로 정리해요." },
  { icon: ClipboardCheckIcon, title: "예약 나눠 맡기", body: "누가 무엇을 예약할지 정해요." },
  { icon: WalletIcon, title: "정산하기", body: "쓴 돈을 적으면 나눠 계산해 줘요." },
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
          - 좌우 24px, 손잡이와 제목 사이 32px, 제목과 단계 사이 32px, 단계 사이 16px
          - 닫기(X)는 모서리에 따로 두고 제목 오른쪽에 48px을 비워, 제목이 X에 붙지 않게
          - 제목 21px 굵게 한 줄, 설명 15px 한 줄 (줄바꿈으로 서랍이 길어져 스크롤이 생기지 않게)
          - 캐릭터는 제목 왼쪽에 작게 붙여 높이를 아낀다
        */}
        <div className="relative mx-auto w-full max-w-md px-6 pt-8 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          <DrawerClose
            aria-label="닫기"
            className="absolute top-1 right-3 flex size-10 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
          >
            <XIcon className="size-6" />
          </DrawerClose>

          <div className="flex items-center gap-4 pr-12">
            <div className="flex size-15 shrink-0 items-center justify-center rounded-full bg-primary-soft">
              <Character className="w-11" />
            </div>
            <div className="min-w-0">
              <DrawerTitle className="text-[21px] leading-snug font-bold tracking-tight text-foreground">김총무가 같이 챙길게요</DrawerTitle>
              <DrawerDescription className="mt-1.5 text-[15px] text-text-muted">카톡 링크 하나로, 앱 설치 없이</DrawerDescription>
            </div>
          </div>

          <ol className="mt-8 flex flex-col gap-4">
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

          {/* 알림은 이 기기에서 켠다 (지원 안 하는 브라우저에선 보이지 않는다) */}
          <NotificationToggle className="mt-4" />

          <div className="mt-6 flex justify-center">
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
