-- 구글 장소 API 요금 아끼기
-- 1) 사진 주소를 하루 동안 DB에도 기억한다. 메모리에만 두면 무료 서버가 잠들었다 깰 때마다 지워져 같은 사진을 다시 사게 된다.
CREATE TABLE google_photo_cache (
    place_id   VARCHAR(300) PRIMARY KEY,
    photo_uri  VARCHAR(2000) NOT NULL,
    fetched_at TIMESTAMPTZ   NOT NULL DEFAULT now()
);

-- 2) 요금 종류별 하루 사용 횟수. 하루 상한을 넘으면 구글을 부르지 않는다 (사진은 이모지로, 검색은 직접 입력으로)
CREATE TABLE google_usage (
    day   DATE        NOT NULL,
    sku   VARCHAR(30) NOT NULL,
    count INT         NOT NULL,
    PRIMARY KEY (day, sku)
);
