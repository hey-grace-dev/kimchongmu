-- 후보마다 고른 이모지. 사진(Google)이 없을 때 카드 그림 대신 보여준다.
-- 비어 있으면 화면이 분류(맛집·카페…)에 맞는 기본 이모지를 쓴다.
ALTER TABLE places ADD COLUMN emoji VARCHAR(32);
