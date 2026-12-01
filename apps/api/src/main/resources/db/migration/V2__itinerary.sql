-- 일정(itinerary_items) 보완. V1에서 테이블만 만들어 두었던 것을 실제로 쓰기 전에 다듬는다.

-- 장소 없이 직접 적는 일정("공항 이동", "호텔 체크인")의 제목
ALTER TABLE itinerary_items ADD COLUMN title VARCHAR(200);
ALTER TABLE itinerary_items
    ADD CONSTRAINT itinerary_items_has_label CHECK (place_id IS NOT NULL OR title IS NOT NULL);

-- 장소를 지우면 일정에서도 지운다. (V1의 SET NULL이면 이름 없는 일정이 남는다)
ALTER TABLE itinerary_items DROP CONSTRAINT itinerary_items_place_id_fkey;
ALTER TABLE itinerary_items
    ADD CONSTRAINT itinerary_items_place_id_fkey FOREIGN KEY (place_id) REFERENCES places (id) ON DELETE CASCADE;

-- 한 장소는 일정에 한 번만. 두 사람이 같은 장소를 동시에 넣어도 DB가 하나만 받는다.
CREATE UNIQUE INDEX itinerary_items_place_uniq ON itinerary_items (place_id) WHERE place_id IS NOT NULL;
