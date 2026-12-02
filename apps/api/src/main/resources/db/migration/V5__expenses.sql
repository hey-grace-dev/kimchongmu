-- 정산(expenses) 보완. V1에서 테이블만 만들어 두었던 것을 실제로 쓰기 전에 다듬는다.

-- 정산 기준 통화가 원화가 아닐 수도 있어서(여행마다 base_currency) 이름을 바꾼다.
-- 뜻: 이 지출 통화 1단위 = 여행 기준 통화 몇 단위인지. 지출할 때의 환율을 저장해 나중에 환율이 바뀌어도 정산 결과가 그대로다.
ALTER TABLE expenses RENAME COLUMN krw_rate TO rate_to_base;
ALTER TABLE expenses ADD CONSTRAINT expenses_rate_positive CHECK (rate_to_base > 0);

-- 누가 기록했는지: "기록한 사람·낸 사람·총무만 지울 수 있다" 규칙에 쓴다
ALTER TABLE expenses ADD COLUMN created_by BIGINT REFERENCES users (id);

ALTER TABLE expenses ADD CONSTRAINT expenses_title_not_blank CHECK (btrim(title) <> '');
