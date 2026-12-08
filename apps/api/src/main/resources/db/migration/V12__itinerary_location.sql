-- 직접 적은 일정("호텔 체크인")에도 지도 위치를 붙일 수 있게 한다.
-- 장소(places)를 새로 만들지 않고 일정 자신에 좌표·주소를 둔다 (장소 탭 목록이 늘어나지 않게).
-- 장소 일정은 장소의 좌표를 쓰므로 여기는 비워 둔다.
ALTER TABLE itinerary_items ADD COLUMN lat DOUBLE PRECISION;
ALTER TABLE itinerary_items ADD COLUMN lng DOUBLE PRECISION;
ALTER TABLE itinerary_items ADD COLUMN address VARCHAR(500);
