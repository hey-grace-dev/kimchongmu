"use client";

import { useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ImageOffIcon, ImagePlusIcon } from "lucide-react";
import { toast } from "sonner";
import { ApiError, deleteTripCover, uploadTripCover, type Trip } from "@/lib/api";
import { MAX_UPLOAD_BYTES, shrinkImage } from "@/lib/image";
import { tripKey } from "@/lib/tripQueries";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { useCurrentTrip } from "./TripContext";

/**
 * 총무: 여행 첫 화면 남색 칸의 표지 사진 고르기.
 * - 사진이 없으면 누르자마자 사진 고르기
 * - 있으면 메뉴: 사진 바꾸기 / 기본 남색으로
 * 올리기 전에 휴대폰에서 사진을 줄인다 (lib/image).
 */
export function CoverPicker() {
  const trip = useCurrentTrip();
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const done = (next: Trip | null) => {
    qc.setQueryData<Trip>(tripKey(trip.id), (old) => (next ?? (old ? { ...old, coverUrl: null } : old)));
    void qc.invalidateQueries({ queryKey: ["my-trips"] });
  };
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const image = await shrinkImage(file);
      if (image.size > MAX_UPLOAD_BYTES) throw new ApiError(413, "too large");
      return uploadTripCover(trip.id, image);
    },
    onSuccess: (next) => {
      done(next);
      toast.success("표지 사진을 바꿨어요");
    },
    onError: (err) =>
      toast.error(
        err instanceof ApiError && err.status === 413
          ? "사진이 너무 커요. 4MB보다 작은 사진을 골라 주세요"
          : err instanceof ApiError && err.status === 400
            ? "사진(JPG·PNG·WEBP)만 올릴 수 있어요"
            : err instanceof ApiError && err.status === 403
              ? "둘러보기에서는 사진을 올릴 수 없어요"
              : err instanceof ApiError && err.status === 507
                ? "사진을 더 올릴 공간이 없어요. 안 쓰는 바우처를 지워 주세요"
                : "사진을 올리지 못했어요. 잠시 후 다시 시도해 주세요",
      ),
  });
  const remove = useMutation({
    mutationFn: () => deleteTripCover(trip.id),
    onSuccess: () => {
      done(null);
      toast.success("기본 남색으로 바꿨어요");
    },
    onError: () => toast.error("바꾸지 못했어요. 잠시 후 다시 시도해 주세요"),
  });
  const busy = upload.isPending || remove.isPending;
  const pick = () => input.current?.click();
  // 글자 없이 동그라미 안에 "사진+더하기" 아이콘만
  const buttonClass =
    "inline-flex size-9 items-center justify-center rounded-full bg-white/15 text-on-hero backdrop-blur-sm transition-colors hover:bg-white/25 disabled:opacity-60";

  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        aria-label="표지 사진 파일"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) upload.mutate(file);
        }}
      />
      {trip.coverUrl ? (
        <DropdownMenu>
          <DropdownMenuTrigger className={buttonClass} disabled={busy} aria-label="표지 사진 바꾸기">
            {busy ? <Spinner className="size-4" /> : <ImagePlusIcon className="size-[18px]" />}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={pick}>
              <ImagePlusIcon /> 사진 바꾸기
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => remove.mutate()}>
              <ImageOffIcon /> 기본 남색으로
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <button type="button" onClick={pick} disabled={busy} className={buttonClass} aria-label="표지 사진 넣기">
          {busy ? <Spinner className="size-4" /> : <ImagePlusIcon className="size-[18px]" />}
        </button>
      )}
    </>
  );
}
