"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeftIcon, CarTaxiFrontIcon, CloudDownloadIcon, ClockIcon, FileTextIcon, MapIcon, XIcon } from "lucide-react";
import { itemAddress, itemName, type ItineraryItem } from "@/lib/api";
import { useBookings } from "@/lib/bookingQueries";
import { bookingTypeOf } from "@/lib/bookings";
import { daysBetween, formatDay, todayIso } from "@/lib/format";
import { googlePlaceUrl, googleSearchUrl } from "@/lib/googleMaps";
import { useTabSwipe } from "@/components/useTabSwipe";
import { useItinerary } from "@/lib/itineraryQueries";
import { useOfflineSavedAt } from "@/lib/offline";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentTrip } from "../TripContext";

/** 지금 시각 "09:30". 1분마다 다시 계산해 "지금·다음"이 저절로 넘어가게 한다 */
function useNowHHMM(): string {
  const read = () => new Date().toTimeString().slice(0, 5);
  const [now, setNow] = useState(read);
  useEffect(() => {
    const t = setInterval(() => setNow(read()), 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** 지도 열기: 직접 넣은 지도 링크가 있으면 그것, 없으면 주소(없으면 이름)로 구글 지도 검색 */
function mapLink(item: ItineraryItem): string | null {
  if (item.place?.mapUrl) return item.place.mapUrl;
  // 직접 적은 일정에 지도 위치를 붙였으면 그 좌표로
  if (item.location) return googlePlaceUrl({ lat: item.location.lat, lng: item.location.lng });
  const query = item.place?.localAddress ?? item.place?.address ?? item.place?.name;
  return query ? googleSearchUrl(query) : null;
}

/**
 * 당일 모드: 여행 중 휴대폰 한 손으로 보는 화면
 * - 오늘(여행 기간이 아니면 가장 가까운 여행 날) 일정을 시간 순서로, 지금·다음 일정을 강조
 * - 장소마다 지도 열기, 현지어 주소를 화면 가득 크게 보여주기(택시 기사에게)
 * - 예약에 올려 둔 바우처를 한곳에 모아 바로 열기
 */
export function TodayView() {
  const trip = useCurrentTrip();
  const { data: items } = useItinerary(trip.id);
  const { data: bookings } = useBookings(trip.id);
  const now = useNowHHMM();
  const savedAt = useOfflineSavedAt(trip.id);
  const today = todayIso();
  const days = trip.startDate && trip.endDate ? daysBetween(trip.startDate, trip.endDate) : [];
  const closest = days.includes(today) ? today : today < (days[0] ?? "") ? days[0] : days[days.length - 1];
  const [day, setDay] = useState<string | undefined>(closest);
  // 휴대폰에서 일정을 좌우로 밀면 전날·다음 날로
  const swipe = useTabSwipe(days, day, setDay);
  const [bigAddress, setBigAddress] = useState<{ name: string; text: string } | null>(null);

  if (days.length === 0) {
    return (
      <div className="mt-10 text-center">
        <h1 className="text-2xl font-bold">당일 모드</h1>
        <p className="mt-2 text-sm text-muted-foreground">여행 날짜를 정하고 일정을 넣으면 여기서 날짜별로 볼 수 있어요.</p>
        <Link href={`/trips/${trip.id}/itinerary`} className={buttonVariants({ className: "mt-6" })}>
          일정으로 가기
        </Link>
      </div>
    );
  }

  const isToday = day === today;
  const dayItems = (items ?? []).filter((i) => i.dayDate === day);
  const timed = dayItems.filter((i) => i.startTime);
  // 지금 = 시작 시간이 지난 일정 중 마지막, 다음 = 아직 시작 안 한 첫 일정 (오늘일 때만)
  const currentId = isToday ? [...timed].reverse().find((i) => i.startTime!.slice(0, 5) <= now)?.id : undefined;
  const nextId = isToday ? timed.find((i) => i.startTime!.slice(0, 5) > now)?.id : undefined;
  const vouchers = (bookings ?? []).flatMap((b) => b.attachments.map((a) => ({ booking: b, attachment: a })));

  return (
    <>
      <Link href={`/trips/${trip.id}/itinerary`} className="inline-flex items-center gap-1 text-sm text-muted-foreground">
        <ArrowLeftIcon className="size-4" /> 전체 일정
      </Link>
      <h1 className="mt-4 text-2xl font-bold">{isToday ? "오늘" : "당일 모드"}</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {trip.title} · {day ? formatDay(day) : ""}
        {isToday ? ` · 지금 ${now}` : ""}
      </p>

      {savedAt ? (
        <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
          <CloudDownloadIcon className="size-3.5" />
          인터넷 없이도 열려요 · {new Date(savedAt).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" })} 저장
        </p>
      ) : null}

      {/* 날짜 고르기: 가로로 밀어서 */}
      <div className="-mx-5 mt-4 flex gap-2 overflow-x-auto px-5 pb-1" role="tablist" aria-label="날짜">
        {days.map((d, i) => (
          <button
            key={d}
            type="button"
            role="tab"
            aria-selected={d === day}
            onClick={() => setDay(d)}
            className={cn(
              "shrink-0 rounded-full border px-3 py-1.5 text-sm",
              d === day ? "border-primary bg-accent font-semibold text-primary" : "border-border text-muted-foreground",
            )}
          >
            {i + 1}일차{d === today ? " · 오늘" : ""}
          </button>
        ))}
      </div>

      <section {...swipe} key={day} className="mt-5 flex min-h-40 animate-in flex-col gap-2 duration-200 fade-in" aria-label="일정">
        {items === undefined ? (
          [0, 1, 2].map((i) => <Skeleton key={i} className="h-20 w-full rounded-lg" />)
        ) : dayItems.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
            이날은 일정이 없어요.
          </p>
        ) : (
          dayItems.map((item) => {
            const isCurrent = item.id === currentId;
            const isNext = item.id === nextId;
            const map = mapLink(item);
            const local = item.place?.localAddress;
            return (
              <article
                key={item.id}
                className={cn(
                  "rounded-lg border bg-card p-4",
                  isCurrent ? "border-point ring-2 ring-point/30" : isNext ? "border-primary/50" : "border-border",
                )}
              >
                <div className="flex items-center gap-2 text-sm">
                  {item.startTime ? (
                    <span className="inline-flex items-center gap-1 font-semibold tabular-nums">
                      <ClockIcon className="size-3.5" /> {item.startTime.slice(0, 5)}
                    </span>
                  ) : null}
                  {isCurrent ? <span className="rounded-full bg-point px-2 py-0.5 text-xs font-semibold text-on-point">지금</span> : null}
                  {isNext ? <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-primary">다음</span> : null}
                </div>
                <h2 className="mt-1 text-lg font-bold">{itemName(item)}</h2>
                {itemAddress(item) ? <p className="text-sm text-muted-foreground">{itemAddress(item)}</p> : null}
                {item.memo ? <p className="mt-1 text-sm">{item.memo}</p> : null}
                {map || local ? (
                  <div className="mt-3 flex gap-2">
                    {map ? (
                      <a href={map} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline", size: "sm" })}>
                        <MapIcon /> 지도
                      </a>
                    ) : null}
                    {local ? (
                      <button
                        type="button"
                        onClick={() => setBigAddress({ name: itemName(item), text: local })}
                        className={buttonVariants({ variant: "outline", size: "sm" })}
                      >
                        <CarTaxiFrontIcon /> 택시 기사에게 보여주기
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </article>
            );
          })
        )}
      </section>

      <section className="mt-8" aria-label="바우처">
        <h2 className="text-sm font-semibold text-muted-foreground">바우처 {vouchers.length > 0 ? vouchers.length : ""}</h2>
        {vouchers.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            할 일 탭에서 예약 확인서나 티켓 사진을 올려 두면 여기서 바로 열 수 있어요.
          </p>
        ) : (
          <ul className="mt-2 flex flex-col gap-2">
            {vouchers.map(({ booking, attachment }) => {
              const { icon: Icon } = bookingTypeOf(booking.type);
              return (
                <li key={attachment.id}>
                  <a
                    href={attachment.url}
                    target="_blank"
                    rel="noopener"
                    className="flex items-center gap-3 rounded-lg border border-border bg-card px-4 py-3"
                  >
                    <Icon className="size-5 text-muted-foreground" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{booking.title}</span>
                      <span className="block truncate text-xs text-muted-foreground">{attachment.fileName}</span>
                    </span>
                    <FileTextIcon className="size-4 text-muted-foreground" />
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* 택시 기사에게 보여주기: 화면 가득, 아주 크게 */}
      {bigAddress ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${bigAddress.name} 주소`}
          className="fixed inset-0 z-50 mx-auto flex max-w-md flex-col bg-background p-6 pt-[calc(1.5rem+env(safe-area-inset-top))]"
        >
          <button
            type="button"
            onClick={() => setBigAddress(null)}
            className="self-end rounded-full p-2 text-muted-foreground"
            aria-label="닫기"
          >
            <XIcon className="size-7" />
          </button>
          <p className="mt-4 text-lg text-muted-foreground">{bigAddress.name}</p>
          <p className="mt-4 text-4xl leading-snug font-bold break-words">{bigAddress.text}</p>
        </div>
      ) : null}
    </>
  );
}
