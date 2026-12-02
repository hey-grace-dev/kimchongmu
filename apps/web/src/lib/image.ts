/** 서버 한도는 5MB지만, 배포 환경 앞단(Vercel)의 요청 크기 제한을 생각해 4MB로 막는다 */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

const MAX_SIDE = 1600;

/**
 * 사진을 올리기 전에 휴대폰에서 줄인다: 긴 쪽 1600px, JPEG 품질 0.85.
 * 휴대폰 원본 사진(3~5MB)이 보통 300KB~1MB가 되고, 바우처 글씨는 충분히 읽힌다.
 *
 * - PDF는 그대로 둔다.
 * - 브라우저가 못 여는 사진(대부분 브라우저의 HEIC)은 그대로 둔다. 서버가 HEIC도 받는다.
 * - 줄였는데 오히려 커지면(이미 작은 PNG 등) 원본을 쓴다.
 */
export async function shrinkImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) return file;

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file; // 이 브라우저가 열 수 없는 형식
  }

  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!blob || blob.size >= file.size) return file;
  const name = file.name.replace(/\.[^.]+$/, "") + ".jpg";
  return new File([blob], name, { type: "image/jpeg" });
}

/** 1536000 → "1.5MB", 840000 → "820KB" */
export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
  return `${Math.max(1, Math.round(bytes / 1024))}KB`;
}
