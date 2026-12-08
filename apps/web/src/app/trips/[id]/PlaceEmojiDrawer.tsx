"use client";

import { toast } from "sonner";
import type { Place } from "@/lib/api";
import { useChangePlaceEmoji } from "@/lib/placeQueries";
import { categoryOf, placeEmojiOf } from "@/lib/places";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { EmojiPicker } from "@/components/EmojiPicker";

/**
 * 후보 이모지 바꾸기 서랍 (카드 "…" 메뉴 → 이모지 바꾸기).
 * 고르면 바로 저장하고 닫는다. "기본으로"는 분류 기본 이모지로 돌린다.
 */
export function PlaceEmojiDrawer({ tripId, place, onClose }: { tripId: number; place: Place | null; onClose: () => void }) {
  const change = useChangePlaceEmoji(tripId);

  function save(target: Place, emoji: string | null) {
    onClose();
    change.mutate(
      { place: target, emoji },
      {
        onSuccess: (p) => toast.success(`${p.name} · ${placeEmojiOf(p)} 로 바꿨어요`),
        onError: () => toast.error("이모지를 바꾸지 못했어요"),
      },
    );
  }

  return (
    <Drawer open={place !== null} onOpenChange={(open) => (open ? null : onClose())}>
      <DrawerContent>
        {place ? (
          <div className="mx-auto flex w-full max-w-md flex-col">
            <DrawerHeader>
              <DrawerTitle>{place.name} 이모지</DrawerTitle>
              <DrawerDescription>사진이 없을 때 카드에 보여요.</DrawerDescription>
            </DrawerHeader>
            <div className="px-5">
              <EmojiPicker value={place.emoji} onChange={(emoji) => save(place, emoji)} label={`${place.name} 이모지`} />
            </div>
            <DrawerFooter>
              <Button variant="outline" disabled={!place.emoji} onClick={() => save(place, null)}>
                기본으로 ({categoryOf(place.category).emoji} {categoryOf(place.category).label})
              </Button>
            </DrawerFooter>
          </div>
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}
