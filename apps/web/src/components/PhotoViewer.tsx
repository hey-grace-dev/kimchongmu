"use client";

import { useState } from "react";
import Image from "next/image";
import { Dialog } from "@base-ui/react/dialog";
import { XIcon } from "lucide-react";
import character from "@/assets/brand/character.png";
import { placePhotoUrl } from "@/lib/api";

export type PhotoTarget = { googlePlaceId: string | null; name: string; address?: string | null };

/**
 * 장소 사진 크게 보기. 어두운 배경 위에 사진을 화면 가득(비율 유지) 띄운다.
 * 오른쪽 위 X, 바깥 누르기, Esc로 닫힌다. 사진이 없으면 김총무 캐릭터와 안내.
 */
export function PhotoViewer({ target, onClose }: { target: PhotoTarget | null; onClose: () => void }) {
  return (
    <Dialog.Root open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/85 transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup className="fixed inset-0 z-50 flex flex-col items-center justify-center p-4 transition-[opacity,scale] duration-200 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
          {/* 사진 바깥(빈 곳)을 누르면 닫힌다 */}
          <div className="absolute inset-0" onClick={onClose} aria-hidden />
          <Dialog.Close
            aria-label="닫기"
            className="absolute top-[calc(0.75rem+env(safe-area-inset-top))] right-3 z-10 flex size-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <XIcon className="size-6" />
          </Dialog.Close>
          {target ? <PhotoBody key={target.googlePlaceId ?? target.name} target={target} /> : null}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function PhotoBody({ target }: { target: PhotoTarget }) {
  const [failed, setFailed] = useState(false);
  const showPhoto = !!target.googlePlaceId && !failed;
  return (
    <figure className="pointer-events-none relative flex max-h-full w-full max-w-3xl flex-col items-center">
      {showPhoto ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`${placePhotoUrl(target.googlePlaceId!)}?size=large`}
          alt={target.name}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="pointer-events-auto max-h-[75dvh] w-auto max-w-full rounded-lg object-contain"
        />
      ) : (
        <div className="flex aspect-square w-60 flex-col items-center justify-center gap-3 rounded-2xl bg-primary-soft">
          <Image src={character} alt="" sizes="160px" className="h-auto w-28" />
          <p className="text-sm text-text-muted">사진이 없어요</p>
        </div>
      )}
      <figcaption className="mt-4 text-center text-white">
        <Dialog.Title className="text-lg font-bold">{target.name}</Dialog.Title>
        {target.address ? <Dialog.Description className="mt-1 text-sm text-white/70">{target.address}</Dialog.Description> : null}
      </figcaption>
    </figure>
  );
}
