-- 여행 목적지의 좌표와 나라. 목적지를 검색해서 고르면 채워진다(직접 적으면 비어 있음).
-- 쓰는 곳: 후보 장소 검색을 목적지 근처 위주로, 목적지 근처 추천 명소, 지도를 목적지에서 펼치기
ALTER TABLE trips ADD COLUMN lat DOUBLE PRECISION;
ALTER TABLE trips ADD COLUMN lng DOUBLE PRECISION;
ALTER TABLE trips ADD COLUMN country_code CHAR(2);
ALTER TABLE trips ADD CONSTRAINT trips_lat_range CHECK (lat IS NULL OR lat BETWEEN -90 AND 90);
ALTER TABLE trips ADD CONSTRAINT trips_lng_range CHECK (lng IS NULL OR lng BETWEEN -180 AND 180);
