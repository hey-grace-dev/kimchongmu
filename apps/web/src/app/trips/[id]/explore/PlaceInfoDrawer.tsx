"use client";

import { CalendarPlusIcon, ExternalLinkIcon, MapPinIcon, PlusIcon } from "lucide-react";
import type { Place } from "@/lib/api";
import { googlePlaceUrl } from "@/lib/googleMaps";
import { categoryOf } from "@/lib/places";
import { cn } from "@/lib/utils";
import { PlacePhoto } from "@/components/PlacePhoto";
import { Button, buttonVariants } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { Spinner } from "@/components/ui/spinner";
import type { Found } from "./found";

type Props = {
  place: Found | null;
  open: boolean;
  onClose: () => void;
  /** 이미 올린 같은 장소 (있으면 확정·투표 중 표시) */
  existing: Place | undefined;
  /** 그 장소가 이미 일정에 있는지 */
  scheduled: boolean;
  /** day: "이날 일정에 넣기", locate: 직접 적은 일정의 위치로 정하기, candidate: "후보로 올리기" */
  mode: "candidate" | "day" | "locate";
  adding: boolean;
  onAdd: () => void;
};

/**
 * 지도에서 고른 곳의 정보 서랍: 사진, 분류·상태, 주소, 구글 지도, 후보·일정에 넣기.
 * 핀·목록·지도 이름을 누르면 아래에서 올라온다.
 */
export function PlaceInfoDrawer({ place, open, onClose, existing, scheduled, mode, adding, onAdd }: Props) {
  const googleUrl = place ? (place.mapUrl ?? googlePlaceUrl({ lat: place.lat, lng: place.lng, googlePlaceId: place.placeId })) : null;
  const status = existing ? (existing.status === "confirmed" ? (scheduled ? "확정 · 일정에 있음" : "확정") : "투표 중") : null;

  return (
    <Drawer open={open} onOpenChange={(next) => !next && onClose()}>
      <DrawerContent>
        {place ? (
          <div className="mx-auto w-full max-w-md min-w-0 px-5 pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]" aria-label="고른 장소">
            {place.placeId ? <PlacePhoto googlePlaceId={place.placeId} className="h-40 w-full rounded-lg" /> : null}
            <p className={cn("flex items-center gap-1.5 text-xs text-muted-foreground", place.placeId && "mt-3")}>
              {categoryOf(place.category).label}
              {status ? <span className="rounded-full bg-primary-soft px-1.5 py-0.5 font-semibold text-primary">{status}</span> : null}
            </p>
            <DrawerTitle className="text-lg font-bold">{place.name}</DrawerTitle>
            <DrawerDescription className={cn("mt-0.5 text-sm text-muted-foreground", !place.address && "sr-only")}>
              {place.address ?? "주소 정보가 없어요"}
            </DrawerDescription>
            <div className="mt-4 flex gap-2">
              {googleUrl ? (
                <a href={googleUrl} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline" })}>
                  구글 지도 <ExternalLinkIcon />
                </a>
              ) : null}
              {mode === "locate" ? (
                <Button className="flex-1" onClick={onAdd} disabled={adding}>
                  {adding ? <Spinner /> : <MapPinIcon />} 이 위치로 정하기
                </Button>
              ) : mode === "day" ? (
                <Button className="flex-1" onClick={onAdd} disabled={adding || scheduled || existing?.status === "candidate"}>
                  {adding ? <Spinner /> : <CalendarPlusIcon />}
                  {scheduled ? "이미 일정에 있어요" : existing?.status === "candidate" ? "투표 중인 후보예요" : "이날 일정에 넣기"}
                </Button>
              ) : (
                <Button className="flex-1" onClick={onAdd} disabled={adding || !!existing}>
                  {adding ? <Spinner /> : <PlusIcon />}
                  {existing ? "이미 후보에 있어요" : "후보로 올리기"}
                </Button>
              )}
            </div>
          </div>
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}
