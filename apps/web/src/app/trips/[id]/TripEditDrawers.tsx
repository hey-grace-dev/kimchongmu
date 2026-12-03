"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ApiError, type GeoPlace } from "@/lib/api";
import { useUpdateTripDates, useUpdateTripDestination } from "@/lib/tripQueries";
import { DateRangePicker } from "@/components/DateRangePicker";
import { PlaceSearch, useGeoEnabled } from "@/components/PlaceSearch";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { useCurrentTrip } from "./TripContext";

type DrawerProps = { open: boolean; onOpenChange: (open: boolean) => void };

/**
 * 총무: 여행 기간 정하기·바꾸기 (여행 홈 제목 밑 기간을 누르거나, 일정 탭에서 날짜가 없을 때)
 * 줄인 기간 밖에 일정이 남아 있으면 서버가 409로 막는다.
 */
export function EditDatesDrawer({ open, onOpenChange }: DrawerProps) {
  const trip = useCurrentTrip();
  const update = useUpdateTripDates(trip.id);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const startDate = form.get("startDate") as string;
    const endDate = form.get("endDate") as string;
    if (!startDate || !endDate) {
      toast.error("가는 날과 오는 날을 골라 주세요");
      return;
    }
    try {
      await update.mutateAsync({ startDate, endDate });
      toast.success(trip.startDate ? "여행 기간을 바꿨어요" : "여행 날짜를 정했어요");
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof ApiError && err.status === 409 ? "그 기간 밖에 일정이 있어요. 먼저 옮기거나 빼 주세요" : "날짜를 정하지 못했어요",
      );
    }
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        {/* 서랍을 열 때마다 지금 기간으로 다시 채우도록 열려 있을 때만 그린다 */}
        {open ? (
          <form onSubmit={onSubmit} className="mx-auto flex w-full max-w-md flex-col">
            <DrawerHeader>
              <DrawerTitle>여행 기간</DrawerTitle>
              <DrawerDescription className="break-keep">가는 날과 오는 날을 눌러 주세요. 일정 탭의 날짜가 따라 바뀌어요.</DrawerDescription>
            </DrawerHeader>
            <div className="px-4">
              <DateRangePicker id="edit-dates" defaultStart={trip.startDate} defaultEnd={trip.endDate} defaultOpen />
            </div>
            <DrawerFooter>
              <Button type="submit" size="lg" className="w-full" disabled={update.isPending}>
                {update.isPending ? <Spinner /> : null} 저장
              </Button>
            </DrawerFooter>
          </form>
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}

/** 총무: 목적지 바꾸기. 검색으로 고르면 좌표·나라까지 저장해서 추천 장소·지도 가운데가 따라 바뀐다 */
export function EditDestinationDrawer({ open, onOpenChange }: DrawerProps) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>{open ? <DestinationForm onDone={() => onOpenChange(false)} /> : null}</DrawerContent>
    </Drawer>
  );
}

function DestinationForm({ onDone }: { onDone: () => void }) {
  const trip = useCurrentTrip();
  const geoEnabled = useGeoEnabled();
  const update = useUpdateTripDestination(trip.id);
  const [city, setCity] = useState(trip.city ?? "");
  // 검색으로 고르면 채워진다. 글자를 고치면 다른 곳일 수 있어 지운다
  const [picked, setPicked] = useState<GeoPlace | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = city.trim();
    // 이름을 그대로 두고 저장하면 기존 좌표를 지키기 위해 아무것도 보내지 않는다
    if (!picked && name === (trip.city ?? "")) {
      onDone();
      return;
    }
    try {
      await update.mutateAsync({
        city: name || undefined,
        lat: picked?.lat ?? undefined,
        lng: picked?.lng ?? undefined,
        countryCode: picked?.countryCode ?? undefined,
      });
      toast.success(name ? "목적지를 바꿨어요" : "목적지를 지웠어요");
      onDone();
    } catch {
      toast.error("목적지를 바꾸지 못했어요");
    }
  }

  return (
    <form onSubmit={onSubmit} className="mx-auto flex w-full max-w-md flex-col">
      <DrawerHeader>
        <DrawerTitle>어디로 가나요</DrawerTitle>
        <DrawerDescription className="break-keep">도시를 검색해서 고르면 가볼 만한 곳 추천과 지도가 그곳으로 바뀌어요.</DrawerDescription>
      </DrawerHeader>
      <div className="px-4">
        {geoEnabled ? (
          <PlaceSearch
            id="edit-city"
            kind="city"
            defaultValue={trip.city ?? ""}
            placeholder="도시 검색 (예: 오사카, 다낭, 파리)"
            onTextChange={(t) => {
              setCity(t);
              setPicked(null);
            }}
            onPick={(p) => {
              setCity(p.name);
              setPicked(p);
            }}
          />
        ) : (
          <Input
            id="edit-city"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            maxLength={100}
            placeholder="어디로 가나요?"
          />
        )}
        {picked?.address ? <p className="mt-2 text-xs text-muted-foreground">{picked.address}</p> : null}
      </div>
      <DrawerFooter>
        <Button type="submit" size="lg" className="w-full" disabled={update.isPending}>
          {update.isPending ? <Spinner /> : null} 저장
        </Button>
      </DrawerFooter>
    </form>
  );
}
