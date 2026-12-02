"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ApiError, createTrip, type GeoPlace } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { DateRangePicker } from "@/components/DateRangePicker";
import { CurrencySelect } from "@/components/CurrencySelect";
import { PlaceSearch, useGeoEnabled } from "@/components/PlaceSearch";

export function NewTripForm() {
  const router = useRouter();
  const geoEnabled = useGeoEnabled();
  const [submitting, setSubmitting] = useState(false);
  const [city, setCity] = useState("");
  // 목적지를 검색해서 고르면 좌표·나라가 채워진다. 직접 쓰면(다시 고치면) 비운다
  const [destination, setDestination] = useState<GeoPlace | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const value = (name: string) => (form.get(name) as string | null)?.trim() || undefined;

    setSubmitting(true);
    try {
      const trip = await createTrip({
        title: value("title") ?? "",
        city: geoEnabled ? city.trim() || undefined : value("city"),
        startDate: value("startDate"),
        endDate: value("endDate"),
        baseCurrency: value("baseCurrency"),
        lat: destination?.lat ?? undefined,
        lng: destination?.lng ?? undefined,
        countryCode: destination?.countryCode ?? undefined,
      });
      toast.success("여행을 만들었어요. 친구들을 초대해 보세요!");
      router.push(`/trips/${trip.id}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        // 로그인이 안 돼 있으면 로그인하고 이 화면으로 돌아오게
        router.push(`/login?next=${encodeURIComponent("/trips/new")}`);
        return;
      }
      toast.error("여행을 만들지 못했어요. 잠시 후 다시 시도해 주세요.");
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-6 flex flex-1 flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Label htmlFor="title">여행 이름</Label>
        <Input id="title" name="title" required maxLength={100} placeholder="예) 친구들과 여름휴가" />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="city">어디로 가나요</Label>
        {geoEnabled ? (
          <>
            <PlaceSearch
              id="city"
              kind="city"
              placeholder="도시 검색 (예: 오사카, 다낭, 파리)"
              onTextChange={(t) => {
                setCity(t);
                setDestination(null);
              }}
              onPick={(p) => {
                setCity(p.name);
                setDestination(p);
              }}
            />
            {destination ? (
              <p className="text-xs text-muted-foreground">
                {destination.address ?? destination.name}
                {destination.currency ? ` · 현지 통화 ${destination.currency}는 지출 기록할 때 기본으로 골라 드려요` : ""}
              </p>
            ) : null}
          </>
        ) : (
          <Input id="city" name="city" maxLength={100} placeholder="어디로 가나요?" />
        )}
      </div>

      {/* 기간은 달력에서 범위로 고른다. 날짜를 두 칸에 따로 넣으면 순서가 뒤바뀔 수 있는데, 범위 선택은 그럴 일이 없다 */}
      <div className="flex flex-col gap-2">
        <Label htmlFor="dates">여행 기간</Label>
        <DateRangePicker id="dates" />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="baseCurrency">정산 기준 통화</Label>
        <CurrencySelect id="baseCurrency" name="baseCurrency" defaultValue="KRW" className="w-full" />
        <p className="text-xs text-muted-foreground">마지막에 서로 보낼 돈을 이 통화로 계산해요. 보통 원화로 두면 돼요.</p>
      </div>

      <div className="mt-auto pt-6">
        <Button type="submit" size="lg" className="w-full" disabled={submitting}>
          {submitting ? <Spinner /> : null}
          {submitting ? "만드는 중…" : "여행 만들기"}
        </Button>
      </div>
    </form>
  );
}
