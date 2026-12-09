-- 김총무 핵심 지표 쿼리 모음
--
-- 보는 법: Neon 콘솔(https://console.neon.tech) → 김총무 프로젝트 → SQL Editor에
--          보고 싶은 쿼리 하나를 붙여 넣고 Run.
-- 모두 읽기만 하는 쿼리입니다(SELECT). 둘러보기 데모(kakao_id가 'demo:'로 시작)는 뺍니다.
-- 둘러보기 데모 여행은 하루가 지나면 지워지므로, 데모 숫자는 최근 하루치만 나옵니다.


-- 1. 한눈에: 가입자, 여행, 평균 인원, 이번 주 새로 만든 여행
WITH real_trips AS (
  SELECT t.* FROM trips t JOIN users u ON u.id = t.created_by
  WHERE u.kakao_id NOT LIKE 'demo:%'
)
SELECT
  (SELECT count(*) FROM users WHERE kakao_id NOT LIKE 'demo:%')                     AS 가입자,
  (SELECT count(*) FROM real_trips)                                                  AS 여행,
  (SELECT round(avg(n), 1) FROM (
     SELECT count(*) AS n FROM trip_members m JOIN real_trips t ON t.id = m.trip_id
     GROUP BY m.trip_id) x)                                                          AS 여행당_평균_인원,
  (SELECT count(*) FROM real_trips WHERE created_at > now() - interval '7 days')    AS 이번주_새_여행,
  (SELECT count(*) FROM users WHERE kakao_id LIKE 'demo:%:me')                      AS 최근_둘러보기;


-- 2. 퍼널: 여행을 만든 뒤 어디까지 갔나 (여행 수와 비율)
--    친구 초대 → 후보 올림 → 투표 → 확정 → 일정 → 할 일 → 지출 기록
WITH real_trips AS (
  SELECT t.id FROM trips t JOIN users u ON u.id = t.created_by
  WHERE u.kakao_id NOT LIKE 'demo:%'
),
steps AS (
  SELECT
    t.id,
    (SELECT count(*) FROM trip_members m WHERE m.trip_id = t.id) > 1                           AS 초대,
    EXISTS (SELECT 1 FROM places p WHERE p.trip_id = t.id)                                      AS 후보,
    EXISTS (SELECT 1 FROM votes v JOIN places p ON p.id = v.place_id WHERE p.trip_id = t.id)    AS 투표,
    EXISTS (SELECT 1 FROM places p WHERE p.trip_id = t.id AND p.status = 'confirmed')           AS 확정,
    EXISTS (SELECT 1 FROM itinerary_items i WHERE i.trip_id = t.id)                             AS 일정,
    EXISTS (SELECT 1 FROM bookings b WHERE b.trip_id = t.id)                                    AS 할일,
    EXISTS (SELECT 1 FROM expenses e WHERE e.trip_id = t.id)                                    AS 지출
  FROM real_trips t
)
SELECT 단계, 여행수, round(100.0 * 여행수 / NULLIF((SELECT count(*) FROM steps), 0)) AS 비율_퍼센트
FROM (VALUES
  (1, '여행 만듦',   (SELECT count(*) FROM steps)),
  (2, '친구 초대',   (SELECT count(*) FROM steps WHERE 초대)),
  (3, '후보 올림',   (SELECT count(*) FROM steps WHERE 후보)),
  (4, '투표',        (SELECT count(*) FROM steps WHERE 투표)),
  (5, '장소 확정',   (SELECT count(*) FROM steps WHERE 확정)),
  (6, '일정 짬',     (SELECT count(*) FROM steps WHERE 일정)),
  (7, '할 일 만듦',  (SELECT count(*) FROM steps WHERE 할일)),
  (8, '지출 기록',   (SELECT count(*) FROM steps WHERE 지출))
) AS f(순서, 단계, 여행수)
ORDER BY 순서;


-- 3. 참여도: 초대받은 친구(총무 제외) 중 투표까지 한 사람 비율
WITH real_trips AS (
  SELECT t.id FROM trips t JOIN users u ON u.id = t.created_by
  WHERE u.kakao_id NOT LIKE 'demo:%'
),
friends AS (
  SELECT m.trip_id, m.user_id FROM trip_members m
  JOIN real_trips t ON t.id = m.trip_id
  WHERE m.role = 'member'
)
SELECT
  count(*)                                                   AS 초대받은_친구,
  count(*) FILTER (WHERE EXISTS (
    SELECT 1 FROM votes v JOIN places p ON p.id = v.place_id
    WHERE p.trip_id = f.trip_id AND v.user_id = f.user_id))  AS 투표한_친구,
  round(100.0 * count(*) FILTER (WHERE EXISTS (
    SELECT 1 FROM votes v JOIN places p ON p.id = v.place_id
    WHERE p.trip_id = f.trip_id AND v.user_id = f.user_id)) / NULLIF(count(*), 0)) AS 투표율_퍼센트
FROM friends f;


-- 4. 할 일 완료율과 마감 지난 할 일
SELECT
  count(*)                                                           AS 할일,
  count(*) FILTER (WHERE b.status = 'booked')                        AS 완료,
  round(100.0 * count(*) FILTER (WHERE b.status = 'booked') / NULLIF(count(*), 0)) AS 완료율_퍼센트,
  count(*) FILTER (WHERE b.status = 'todo' AND b.due_date < current_date) AS 마감_지남
FROM bookings b
JOIN trips t ON t.id = b.trip_id
JOIN users u ON u.id = t.created_by
WHERE u.kakao_id NOT LIKE 'demo:%';


-- 5. 주별 추이: 새 가입자와 새 여행 (최근 12주)
SELECT
  to_char(w, 'YYYY-MM-DD')                                                        AS 주_시작,
  (SELECT count(*) FROM users u
     WHERE u.kakao_id NOT LIKE 'demo:%' AND date_trunc('week', u.created_at) = w)  AS 새_가입자,
  (SELECT count(*) FROM trips t JOIN users u ON u.id = t.created_by
     WHERE u.kakao_id NOT LIKE 'demo:%' AND date_trunc('week', t.created_at) = w)  AS 새_여행
FROM generate_series(date_trunc('week', now()) - interval '11 weeks', date_trunc('week', now()), interval '1 week') AS w
ORDER BY w;


-- 6. 기능별 사용: 송금 링크·알림·바우처를 쓰는 비율
SELECT
  (SELECT count(*) FROM users WHERE kakao_id NOT LIKE 'demo:%')                                AS 가입자,
  (SELECT count(*) FROM users WHERE kakao_id NOT LIKE 'demo:%' AND payment_link IS NOT NULL)  AS 송금링크_등록,
  (SELECT count(DISTINCT user_id) FROM push_subscriptions)                                     AS 알림_켬,
  (SELECT count(*) FROM attachments)                                                           AS 바우처_파일;
