"use client";

import { use, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CalendarDaysIcon, ClipboardCheckIcon, HouseIcon, MapPinIcon, WalletIcon } from "lucide-react";
import { ApiError, fetchBookings, fetchItinerary, fetchMe, fetchPlaces, fetchSettlement } from "@/lib/api";
import { bookingsKey, useBookings } from "@/lib/bookingQueries";
import { settlementKey } from "@/lib/expenseQueries";
import { itineraryKey } from "@/lib/itineraryQueries";
import { placesKey } from "@/lib/placeQueries";
import { saveTripForOffline } from "@/lib/offline";
import { useTrip } from "@/lib/tripQueries";
import { useTripEvents } from "@/lib/useTripEvents";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { Character } from "@/components/brand/Brand";
import { TripProvider } from "./TripContext";

/**
 * 여행 화면의 뼈대(모든 탭 공통).
 * - 여행 정보를 한 번 불러와 탭들에 나눠 준다. 탭을 옮겨도 다시 불러오지 않는다.
 * - 실시간 알림 구독도 여기서 한 번만 한다. 탭을 옮겨도 연결이 끊겼다 다시 붙지 않는다.
 * - 로그인이 안 됐으면 로그인으로, 멤버가 아니거나 없는 여행이면 안내 화면.
 */
export function TripShell({ params, children }: { params: Promise<{ id: string }>; children: React.ReactNode }) {
  const { id } = use(params);
  const tripId = Number(id);
  const validId = Number.isSafeInteger(tripId) && tripId > 0;
  const router = useRouter();
  const pathname = usePathname();
  const { data: trip, error } = useTrip(tripId, validId);
  usePrefetchTripLists(tripId, validId);
  const status = error instanceof ApiError ? error.status : null;

  useEffect(() => {
    // 보고 있던 탭(예: /trips/1/bookings)으로 돌아오게 지금 주소를 넘긴다
    if (status === 401) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [status, pathname, router]);

  if (!validId || status === 404) return <TripMessage title="여행을 찾을 수 없어요" body="초대받은 여행이라면 받은 초대 링크로 다시 들어와 주세요." />;
  if (error && status !== 401) return <TripMessage title="여행을 불러오지 못했어요" body="잠시 후 다시 시도해 주세요." />;
  if (!trip) return <TripSkeleton />;

  return (
    <TripProvider value={trip}>
      <TripRealtime tripId={trip.id} />
      <TripOfflineSave tripId={trip.id} />
      {children}
      <TripTabs tripId={trip.id} />
    </TripProvider>
  );
}

/**
 * 여행 정보와 동시에 각 탭이 쓰는 목록도 미리 불러온다.
 * 이렇게 안 하면 "여행 정보 도착 → 화면 그림 → 그제야 후보 목록 요청" 순서로 기다림이 이어진다(느린 휴대폰 망에서 1초 이상).
 * 멤버가 아니면 이 요청들은 404로 끝나고 화면에는 쓰이지 않는다.
 */
function usePrefetchTripLists(tripId: number, enabled: boolean) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!enabled) return;
    const lists = [
      [placesKey(tripId), () => fetchPlaces(tripId)],
      [itineraryKey(tripId), () => fetchItinerary(tripId)],
      [bookingsKey(tripId), () => fetchBookings(tripId)],
      [settlementKey(tripId), () => fetchSettlement(tripId)],
      [["me"], fetchMe],
    ] as const;
    for (const [queryKey, queryFn] of lists) void qc.prefetchQuery({ queryKey, queryFn: queryFn as () => Promise<unknown> });
  }, [qc, tripId, enabled]);
}

/** 멤버로 확인된 뒤에만 구독한다 (멤버가 아니면 서버가 404로 거절하고 재연결만 반복하게 된다) */
function TripRealtime({ tripId }: { tripId: number }) {
  useTripEvents(tripId);
  return null;
}

/**
 * 여행을 열면 뒤에서 조용히 휴대폰에 저장해 둔다(화면·데이터·바우처).
 * 바우처 목록을 알아야 해서 예약 목록을 불러온 뒤에 한다. 바우처가 새로 올라오면 다시 저장한다.
 */
function TripOfflineSave({ tripId }: { tripId: number }) {
  const { data: bookings } = useBookings(tripId);
  const voucherKey = bookings?.flatMap((b) => b.attachments.map((a) => a.url)).join("\n");
  useEffect(() => {
    if (voucherKey === undefined) return;
    // 화면이 다 그려진 뒤, 사용자의 다른 요청과 겹치지 않게 조금 늦게
    const t = setTimeout(() => void saveTripForOffline(tripId, voucherKey ? voucherKey.split("\n") : []), 2000);
    return () => clearTimeout(t);
  }, [tripId, voucherKey]);
  return null;
}

/**
 * 휴대폰에서 엄지가 닿는 아래쪽 탭. 화면 맨 아래에 늘 붙어 있다 (눌러서만 옮긴다. 밀어서 넘기지 않는다).
 * - 라벨은 짧게: 홈(내 여행 목록) · 장소(이 여행 첫 화면: 가고 싶은 곳·투표) · 일정 · 할 일(예약·할 일·준비물) · 정산
 * - 켜진 탭은 아이콘 뒤에 연한 남색 알약을 깐다. 양옆 여백을 넉넉히 둬서 엄지가 끝에 닿지 않게
 */
function TripTabs({ tripId }: { tripId: number }) {
  const pathname = usePathname();
  // 당일 모드는 "오늘의 일정"이라 일정 탭에 묶었다 (일정 화면 오른쪽 위 버튼으로 들어가고, 들어가도 일정 탭이 켜져 있다)
  const tabs = [
    { href: "/", label: "홈", icon: HouseIcon, also: [] as string[] },
    { href: `/trips/${tripId}`, label: "장소", icon: MapPinIcon, also: [`/trips/${tripId}/explore`] },
    { href: `/trips/${tripId}/itinerary`, label: "일정", icon: CalendarDaysIcon, also: [`/trips/${tripId}/today`, `/trips/${tripId}/itinerary/find`] },
    { href: `/trips/${tripId}/bookings`, label: "할 일", icon: ClipboardCheckIcon, also: [] },
    { href: `/trips/${tripId}/settlement`, label: "정산", icon: WalletIcon, also: [] },
  ];
  return (
    <nav
      aria-label="여행 메뉴"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background pb-[env(safe-area-inset-bottom)]"
    >
      {/* 켜진 탭만 남색 알약에 아이콘+이름, 나머지는 아이콘만 (이름은 화면 읽기용으로 남긴다) */}
      <ul className="mx-auto flex max-w-md items-center justify-between px-6 pt-2 pb-2.5">
        {tabs.map(({ href, label, icon: Icon, also }) => {
          const active = pathname === href || also.includes(pathname);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-10 items-center justify-center rounded-full transition-all duration-200",
                  active
                    ? "gap-1.5 bg-primary px-3.5 text-[13px] font-bold text-primary-foreground"
                    : "w-10 text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className={active ? "size-[18px]" : "size-[22px]"} strokeWidth={active ? 2.3 : 1.9} aria-hidden />
                <span className={active ? undefined : "sr-only"}>{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function TripMessage({ title, body }: { title: string; body: string }) {
  return (
    <div className="mt-16 flex flex-col items-center text-center">
      <Character className="w-24" />
      <p className="mt-4 font-semibold">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{body}</p>
      <Link href="/" className="mt-6 text-sm font-semibold text-primary">
        처음으로
      </Link>
    </div>
  );
}

/**
 * 불러오는 동안 실제 화면과 같은 자리에 회색 막대를 보여준다(스켈레톤).
 * "불러오는 중…" 글자보다 화면이 덜 흔들리고, 무엇이 나올지 미리 짐작할 수 있다.
 */
export function TripSkeleton() {
  return (
    <div aria-busy="true" aria-label="여행 불러오는 중">
      <Skeleton className="h-4 w-16" />
      <Skeleton className="mt-5 h-8 w-3/4" />
      <Skeleton className="mt-3 h-4 w-1/2" />
      <Skeleton className="mt-10 h-4 w-20" />
      <div className="mt-3 flex flex-col gap-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-3 rounded-lg border border-border px-4 py-3">
            <Skeleton className="size-8 rounded-full" />
            <Skeleton className="h-4 w-24" />
          </div>
        ))}
      </div>
    </div>
  );
}
