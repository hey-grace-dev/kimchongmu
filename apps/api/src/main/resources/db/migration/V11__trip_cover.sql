-- 여행 표지 사진. 파일 내용은 바우처처럼 stored_files에 두고, 여기에는 키만 적는다.
-- 없으면 화면은 기본 남색 그대로.
ALTER TABLE trips ADD COLUMN cover_key VARCHAR(64);
