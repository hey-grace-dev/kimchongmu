-- 예약·할 일(bookings) 보완. V1에서 테이블만 만들어 두었던 것을 실제로 쓰기 전에 다듬는다.
-- (이미 배포된 DB에도 순서대로 적용되도록 V1을 고치지 않고 새 파일로 추가한다)

-- 누가 만들었는지: "만든 사람이나 총무만 지울 수 있다" 규칙에 쓴다.
-- 기존 행은 없지만, 있더라도 마이그레이션이 실패하지 않게 NULL을 허용한다.
ALTER TABLE bookings ADD COLUMN created_by BIGINT REFERENCES users (id);

-- 언제 만들었는지: 같은 조건이면 먼저 만든 것이 위로 오게 정렬한다.
ALTER TABLE bookings ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- 할 일 이름이 공백뿐이면 안 된다 (서버에서도 검사하지만 DB가 마지막 안전장치)
ALTER TABLE bookings ADD CONSTRAINT bookings_title_not_blank CHECK (btrim(title) <> '');
