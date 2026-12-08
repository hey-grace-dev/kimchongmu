"use client";

import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Carousel, CarouselContent, CarouselItem, type CarouselApi } from "@/components/ui/carousel";

/** 한 장에 몇 개씩 */
const PER_PAGE = 3;

/**
 * 후보가 많을 때 몇 개씩 묶어 옆으로 넘기는 슬라이드 (shadcn Carousel = embla).
 * 아래 점: 지금 몇 번째 장인지. 눌러서 그 장으로 간다.
 * 카드 안의 "…" 메뉴에 확정·빼기·지우기가 있어서, 슬라이드 안 카드는 밀기 버튼 없이 그린다 (손짓이 겹치지 않게).
 */
export function CandidatePages<T>({ items, render, label }: { items: T[]; render: (item: T) => ReactNode; label: string }) {
  const [api, setApi] = useState<CarouselApi>();
  const [current, setCurrent] = useState(0);
  const pages: T[][] = [];
  for (let i = 0; i < items.length; i += PER_PAGE) pages.push(items.slice(i, i + PER_PAGE));

  useEffect(() => {
    if (!api) return;
    const onSelect = () => setCurrent(api.selectedScrollSnap());
    // 목록이 바뀌어 장 수가 줄면 embla가 다시 맞춘 위치를 따른다
    api.on("select", onSelect).on("reInit", onSelect);
    // 서랍·메뉴가 닫히며 다른 장의 버튼으로 포커스가 돌아오면 브라우저가 틀(overflow-hidden)을 직접 가로 스크롤해
    // 카드가 반쯤 밀려 보인다. 그 스크롤은 되돌리고, 포커스가 있는 장으로 embla가 넘긴다
    const root = api.rootNode();
    const onScroll = () => {
      if (root.scrollLeft === 0) return;
      root.scrollLeft = 0;
      const page = api.slideNodes().findIndex((slide) => slide.contains(document.activeElement));
      if (page >= 0) api.scrollTo(page, true);
    };
    root.addEventListener("scroll", onScroll);
    return () => {
      api.off("select", onSelect).off("reInit", onSelect);
      root.removeEventListener("scroll", onScroll);
    };
  }, [api]);

  return (
    <div>
      <Carousel setApi={setApi} opts={{ align: "start" }} aria-label={label}>
        {/* 장마다 높이가 달라도(마지막 장은 덜 찬다) 위쪽을 맞춘다 */}
        <CarouselContent className="items-start">
          {pages.map((page, i) => (
            <CarouselItem key={i} aria-label={`${pages.length}장 중 ${i + 1}장`} className="flex flex-col gap-2">
              {page.map(render)}
            </CarouselItem>
          ))}
        </CarouselContent>
      </Carousel>
      <div className="mt-3 flex justify-center gap-1.5">
        {pages.map((_, i) => (
          <button
            key={i}
            type="button"
            aria-label={`${i + 1}장 보기`}
            aria-current={i === current}
            onClick={() => api?.scrollTo(i)}
            className="flex size-6 items-center justify-center"
          >
            <span className={cn("block h-1.5 rounded-full transition-all", i === current ? "w-5 bg-primary" : "w-1.5 bg-muted-foreground/30")} />
          </button>
        ))}
      </div>
    </div>
  );
}
