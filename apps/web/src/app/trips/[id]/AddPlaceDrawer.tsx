"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { MapIcon } from "lucide-react";
import { toast } from "sonner";
import type { GeoPlace, PlaceCategory } from "@/lib/api";
import { useAddPlace } from "@/lib/placeQueries";
import { placeCategories, placeEmojiOf } from "@/lib/places";
import { cn } from "@/lib/utils";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { PlaceSearch, useGeoEnabled } from "@/components/PlaceSearch";
import { EmojiPicker } from "@/components/EmojiPicker";

/**
 * 후보 올리기. 휴대폰에서 엄지로 쓰기 좋게 아래에서 올라오는 서랍(drawer)에 폼을 넣었다.
 * 장소 검색이 켜져 있으면(서버에 Google 키) 위에서 검색해 고르면 아래 칸이 모두 채워진다. 직접 적어도 된다.
 */
const EMPTY = { name: "", address: "", localAddress: "", mapUrl: "" };

/**
 * 후보 올리기 서랍. 열기 버튼은 PlacesSection에 있고, 이 파일(서랍·검색 코드, 100KB가량)은
 * 처음 열 때 불러온다 — 여행 첫 화면이 더 빨리 뜨게.
 */
export function AddPlaceDrawer({
  tripId,
  bias,
  open,
  onOpenChange,
}: {
  tripId: number;
  bias?: { lat: number; lng: number };
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const geoEnabled = useGeoEnabled();
  const setOpen = onOpenChange;
  const [category, setCategory] = useState<PlaceCategory>("food");
  const [fields, setFields] = useState(EMPTY);
  // 검색으로 고른 장소의 좌표. 이름을 직접 고치면 다른 장소일 수 있어 지운다
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  // 검색으로 고른 장소의 Google ID (사진용). 이름을 직접 고치면 좌표처럼 지운다
  const [googlePlaceId, setGooglePlaceId] = useState<string | null>(null);
  // 사진이 없을 때 보여줄 이모지. 안 고르면 분류 기본 이모지
  const [emoji, setEmoji] = useState<string | null>(null);
  const set = (key: keyof typeof EMPTY) => (e: { target: { value: string } }) => {
    setFields((f) => ({ ...f, [key]: e.target.value }));
    if (key === "name") {
      setCoords(null);
      setGooglePlaceId(null);
    }
  };

  function fillFrom(p: GeoPlace) {
    setFields({ name: p.name, address: p.address ?? "", localAddress: p.localAddress ?? "", mapUrl: p.mapUrl ?? "" });
    setCategory(p.category);
    setCoords(p.lat != null && p.lng != null ? { lat: p.lat, lng: p.lng } : null);
    setGooglePlaceId(p.placeId);
  }
  const add = useAddPlace(tripId);
  const submitting = add.isPending;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const value = (v: string) => v.trim() || undefined;

    try {
      // 성공하면 useAddPlace가 목록 캐시에 붙인다
      const place = await add.mutateAsync({
        name: fields.name.trim(),
        address: value(fields.address),
        localAddress: value(fields.localAddress),
        mapUrl: value(fields.mapUrl),
        category,
        lat: coords?.lat,
        lng: coords?.lng,
        googlePlaceId: googlePlaceId ?? undefined,
        emoji: emoji ?? undefined,
      });
      toast.success(`"${place.name}"을(를) 후보로 올렸어요`);
      setOpen(false);
      setCategory("food");
      setFields(EMPTY);
      setCoords(null);
      setGooglePlaceId(null);
      setEmoji(null);
    } catch {
      toast.error("후보를 올리지 못했어요", { description: "지도 링크는 https:// 로 시작해야 해요." });
    }
  }

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerContent>
        <form onSubmit={onSubmit} className="mx-auto flex w-full max-w-md flex-col">
          <DrawerHeader>
            <DrawerTitle>가고 싶은 곳 올리기</DrawerTitle>
            <DrawerDescription>친구들이 투표하고, 총무가 확정해요.</DrawerDescription>
          </DrawerHeader>

          <div className="flex min-w-0 flex-col gap-5 px-5 pb-2">
            <Link
              href={`/trips/${tripId}/explore`}
              onClick={() => setOpen(false)}
              className={buttonVariants({ variant: "outline", className: "w-full" })}
            >
              <MapIcon /> 지도에서 찾기
            </Link>
            {geoEnabled ? (
              <div className="flex flex-col gap-2">
                <Label htmlFor="place-search">장소 검색</Label>
                <PlaceSearch id="place-search" kind="place" placeholder="식당·카페·명소 이름으로 검색" bias={bias} onPick={fillFrom} />
                <p className="text-xs text-muted-foreground">고르면 아래 칸이 채워져요. 검색에 없으면 직접 적어 주세요.</p>
              </div>
            ) : null}
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-medium">분류</legend>
              <div className="flex flex-wrap gap-2">
                {placeCategories.map(({ value, label, icon: Icon }) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={category === value}
                    onClick={() => setCategory(value)}
                    className={cn(
                      "inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors",
                      category === value
                        ? "border-primary bg-accent font-semibold text-primary"
                        : "border-border text-muted-foreground hover:bg-muted",
                    )}
                  >
                    <Icon className="size-4" /> {label}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 flex w-full items-center justify-between text-sm font-medium">
                <span>이모지 (선택)</span>
                <span className="text-xs font-normal text-muted-foreground">
                  사진이 없으면 <span className="text-base">{placeEmojiOf({ emoji, category })}</span> 로 보여요
                </span>
              </legend>
              <EmojiPicker value={emoji} onChange={setEmoji} label="후보 이모지" />
            </fieldset>

            <div className="flex flex-col gap-2">
              <Label htmlFor="place-name">이름</Label>
              <Input id="place-name" required maxLength={200} value={fields.name} onChange={set("name")} placeholder="가고 싶은 식당·카페·장소 이름" />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="place-address">주소 (선택)</Label>
              <Input id="place-address" maxLength={500} value={fields.address} onChange={set("address")} placeholder="주소나 동네 이름" />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="place-local-address">현지어 주소 (선택)</Label>
              <Input id="place-local-address" maxLength={500} value={fields.localAddress} onChange={set("localAddress")} placeholder="택시 기사에게 보여줄 현지 글자 주소" />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="place-map">지도 링크 (선택)</Label>
              <Input
                id="place-map"
                value={fields.mapUrl}
                onChange={set("mapUrl")}
                type="url"
                inputMode="url"
                maxLength={2000}
                placeholder="구글 지도·네이버 지도에서 공유한 링크"
              />
            </div>
          </div>

          {/* 칸이 많아 길다: 올리기 버튼은 스크롤해도 늘 아래에 보이게 */}
          <DrawerFooter className="sticky bottom-0 z-10 border-t border-border bg-popover">
            <Button type="submit" size="lg" className="w-full" disabled={submitting}>
              {submitting ? <Spinner /> : null}
              {submitting ? "올리는 중…" : "후보로 올리기"}
            </Button>
          </DrawerFooter>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
