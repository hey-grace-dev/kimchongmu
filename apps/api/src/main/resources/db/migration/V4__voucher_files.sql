-- 바우처 파일(예약 확인서·티켓 사진 등).
-- attachments(V1)는 "어느 예약의 어떤 파일인지"를 적고, 파일 내용은 stored_files에 둔다.
-- file_key로 연결하는 구조라, 나중에 파일을 S3 같은 외부 저장소로 옮겨도 attachments는 그대로 쓴다.
-- 지금은 새 계정 없이 쓰려고 DB(Neon 무료 1GB)에 저장하고, 파일 크기를 5MB로 제한한다.

CREATE TABLE stored_files (
    file_key    VARCHAR(64)  PRIMARY KEY,
    content     BYTEA        NOT NULL,
    size_bytes  INT          NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 5242880),
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

ALTER TABLE attachments ADD COLUMN size_bytes INT NOT NULL DEFAULT 0;
CREATE INDEX attachments_booking_idx ON attachments (booking_id);
