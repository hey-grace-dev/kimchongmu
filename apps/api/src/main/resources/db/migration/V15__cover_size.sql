-- 표지 사진 크기를 여행에 기억한다.
-- 파일을 R2에 두면 stored_files에 크기가 남지 않아, 업로드 상한(UploadGuard)이 표지를 세지 못했다.
ALTER TABLE trips ADD COLUMN cover_size_bytes INT;

-- DB에 저장된 기존 표지는 크기를 옮겨 둔다 (R2에 있는 기존 표지는 다음에 바꿀 때부터 센다)
UPDATE trips t SET cover_size_bytes = f.size_bytes
FROM stored_files f
WHERE f.file_key = t.cover_key;
