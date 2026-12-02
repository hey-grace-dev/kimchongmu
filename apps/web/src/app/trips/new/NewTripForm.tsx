"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ApiError, createTrip } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { DateRangePicker } from "@/components/DateRangePicker";

/** 자주 가는 곳의 통화만 골라 둠. 서버는 영문 3자리면 무엇이든 받는다. */
const currencies = [
  { code: "KRW", label: "원 (KRW)" },
  { code: "JPY", label: "엔 (JPY)" },
  { code: "HKD", label: "홍콩달러 (HKD)" },
  { code: "TWD", label: "대만달러 (TWD)" },
  { code: "THB", label: "바트 (THB)" },
  { code: "VND", label: "동 (VND)" },
  { code: "USD", label: "달러 (USD)" },
  { code: "EUR", label: "유로 (EUR)" },
];

export function NewTripForm() {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const value = (name: string) => (form.get(name) as string | null)?.trim() || undefined;

    setSubmitting(true);
    try {
      const trip = await createTrip({
        title: value("title") ?? "",
        city: value("city"),
        startDate: value("startDate"),
        endDate: value("endDate"),
        baseCurrency: value("baseCurrency"),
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
        <Label htmlFor="city">도시</Label>
        <Input id="city" name="city" maxLength={100} placeholder="어디로 가나요?" />
      </div>

      {/* 기간은 달력에서 범위로 고른다. 날짜를 두 칸에 따로 넣으면 순서가 뒤바뀔 수 있는데, 범위 선택은 그럴 일이 없다 */}
      <div className="flex flex-col gap-2">
        <Label htmlFor="dates">여행 기간</Label>
        <DateRangePicker id="dates" />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="baseCurrency">정산 기준 통화</Label>
        <NativeSelect id="baseCurrency" name="baseCurrency" defaultValue="KRW" className="w-full">
          {currencies.map((c) => (
            <NativeSelectOption key={c.code} value={c.code}>
              {c.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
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
