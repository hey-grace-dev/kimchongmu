-- 장소 검색(Google)으로 올린 후보의 Google 장소 ID. 사진을 보여줄 때 쓴다.
-- 직접 입력한 후보는 비어 있다(사진 대신 김총무 기본 이미지).
ALTER TABLE places ADD COLUMN google_place_id VARCHAR(300);
