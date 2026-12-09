"use client";

import { useRef } from "react";
import { FileTextIcon, PaperclipIcon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { ApiError, type Attachment, type Booking } from "@/lib/api";
import { useDeleteAttachment, useUploadAttachment } from "@/lib/bookingQueries";
import { formatBytes, MAX_UPLOAD_BYTES, shrinkImage } from "@/lib/image";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

const MAX_FILES = 10;

/**
 * 예약에 붙은 바우처(예약 확인서·티켓 사진·PDF).
 * - 사진은 누르면 새 탭에서 크게 열린다. 로그인 쿠키가 붙는 같은 주소(/api/attachments/{id})라 멤버만 볼 수 있다.
 * - 올리기 전에 사진을 휴대폰에서 줄인다(lib/image.ts).
 */
export function Vouchers({ tripId, booking, isOrganizer }: { tripId: number; booking: Booking; isOrganizer: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const upload = useUploadAttachment(tripId);
  const remove = useDeleteAttachment(tripId);
  const full = booking.attachments.length >= MAX_FILES;

  async function onPick(files: FileList | null) {
    if (!files) return;
    for (const original of Array.from(files)) {
      const file = await shrinkImage(original);
      if (file.size > MAX_UPLOAD_BYTES) {
        toast.error(`${original.name}: ${formatBytes(MAX_UPLOAD_BYTES)}까지 올릴 수 있어요`);
        continue;
      }
      try {
        await upload.mutateAsync({ bookingId: booking.id, file });
      } catch (e) {
        const message =
          e instanceof ApiError && e.status === 400
            ? "사진(JPG·PNG·WEBP·HEIC)이나 PDF만 올릴 수 있어요"
            : e instanceof ApiError && e.status === 409
              ? `바우처는 ${MAX_FILES}개까지 올릴 수 있어요`
              : e instanceof ApiError && e.status === 403
                ? "둘러보기에서는 파일을 올릴 수 없어요"
                : e instanceof ApiError && e.status === 507
                  ? "파일을 더 올릴 공간이 없어요. 안 쓰는 파일을 지워 주세요"
                  : "올리지 못했어요";
        toast.error(`${original.name}: ${message}`);
      }
    }
    if (input.current) input.current.value = ""; // 같은 파일을 다시 고를 수 있게
  }

  async function onDelete(a: Attachment) {
    try {
      await remove.mutateAsync(a);
      toast(`${a.fileName}을(를) 지웠어요`);
    } catch {
      toast.error("지우지 못했어요");
    }
  }

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium">
          바우처 <span className="text-muted-foreground">{booking.attachments.length > 0 ? booking.attachments.length : ""}</span>
        </p>
        <Button type="button" variant="outline" size="sm" disabled={full || upload.isPending} onClick={() => input.current?.click()}>
          {upload.isPending ? <Spinner /> : <PaperclipIcon />}
          {upload.isPending ? "올리는 중…" : "파일 올리기"}
        </Button>
        <input
          ref={input}
          type="file"
          accept="image/*,application/pdf"
          multiple
          hidden
          onChange={(e) => void onPick(e.target.files)}
        />
      </div>

      {booking.attachments.length === 0 ? (
        <p className="rounded-md border border-dashed border-border px-3 py-3 text-xs text-muted-foreground">
          예약 확인서나 티켓 사진을 올려 두면 여행 당일 바로 열 수 있어요.
        </p>
      ) : (
        <ul className="grid grid-cols-4 gap-2">
          {booking.attachments.map((a) => (
            <li key={a.id} className="relative">
              <a
                href={a.url}
                target="_blank"
                rel="noopener"
                className="flex aspect-square items-center justify-center overflow-hidden rounded-md border border-border bg-muted"
                aria-label={`${a.fileName} 열기`}
              >
                {a.mime.startsWith("image/") && a.mime !== "image/heic" ? (
                  // 로그인 쿠키로 확인하는 사진이라 next/image(서버에서 최적화) 대신 img를 쓴다
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.url} alt="" className="size-full object-cover" loading="lazy" />
                ) : (
                  <span className="flex flex-col items-center gap-1 px-1 text-center">
                    <FileTextIcon className="size-5 text-muted-foreground" />
                    <span className="line-clamp-2 text-[10px] leading-tight break-all text-muted-foreground">{a.fileName}</span>
                  </span>
                )}
              </a>
              {a.uploadedByMe || isOrganizer ? (
                <button
                  type="button"
                  onClick={() => void onDelete(a)}
                  aria-label={`${a.fileName} 지우기`}
                  className="absolute -top-1.5 -right-1.5 flex size-6 items-center justify-center rounded-full border border-border bg-background text-muted-foreground shadow-sm"
                >
                  <XIcon className="size-3.5" />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
