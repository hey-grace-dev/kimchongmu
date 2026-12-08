"use client";

import { useState } from "react";
import Image from "next/image";
import characterWhite from "@/assets/brand/character-white.png";
import { placePhotoUrl, type PlaceCategory } from "@/lib/api";
import { placeEmojiOf } from "@/lib/places";
import { cn } from "@/lib/utils";

/**
 * 장소 사진 (정사각형 썸네일). 크기는 className으로 정한다 (예: "size-16").
 * - Google 장소 ID가 있으면 Google 사진을 띄운다.
 * - 사진이 없으면(직접 입력했거나, Google에 사진이 없거나, 못 불러오면):
 *   우리 후보(place를 넘긴 경우)는 고른 이모지 → 분류 기본 이모지,
 *   그 밖(추천 등)은 톤다운된 남색 바탕에 흰 선 김총무 캐릭터(작게).
 * 사진은 화면에 보일 때만 불러온다(loading="lazy"). 목록이 길어도 처음에 한꺼번에 받지 않게.
 */
export function PlacePhoto({
  googlePlaceId,
  place,
  className,
}: {
  googlePlaceId?: string | null;
  /** 우리 후보의 이모지·분류. 넘기면 사진이 없을 때 이모지를 보여준다 */
  place?: { emoji?: string | null; category?: PlaceCategory | null };
  className?: string;
}) {
  // 실패한 ID를 기억한다. ID가 바뀌면(다른 장소) 다시 시도한다
  const [failedId, setFailedId] = useState<string | null>(null);
  const showPhoto = !!googlePlaceId && failedId !== googlePlaceId;
  const character = !showPhoto && !place;

  return (
    <span className={cn("relative block shrink-0 overflow-hidden rounded-md", character ? "bg-primary/70" : "bg-primary-soft", className)}>
      {showPhoto ? (
        // Google 사진 주소는 매번 달라 next/image 최적화를 거치지 않는다. 주소를 남에게 흘리지 않게 referrer는 보내지 않는다
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={placePhotoUrl(googlePlaceId)}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailedId(googlePlaceId)}
          className="size-full object-cover"
        />
      ) : place ? (
        // 칸 크기에 맞춰 이모지 크기를 정한다 (작은 칸 size-10 ~ 큰 칸 size-16)
        <span aria-hidden className="absolute inset-0 flex items-center justify-center leading-none [container-type:size]">
          <span className="text-[55cqmin]">{placeEmojiOf(place)}</span>
        </span>
      ) : (
        <Image src={characterWhite} alt="" sizes="64px" className="absolute inset-0 m-auto h-auto max-h-[60%] w-[34%] object-contain" />
      )}
    </span>
  );
}
