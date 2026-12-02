-- 웹 푸시 알림
-- 브라우저(기기)마다 구독이 하나씩 생긴다. 한 사람이 폰·노트북에서 켜면 두 줄.
CREATE TABLE push_subscriptions (
    id         BIGSERIAL PRIMARY KEY,
    user_id    BIGINT       NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    -- 브라우저 회사(구글·애플·모질라)의 푸시 서버 주소. 기기마다 다르다
    endpoint   TEXT         NOT NULL UNIQUE,
    -- 알림 내용을 그 기기만 풀 수 있게 암호화할 때 쓰는 공개키·비밀값 (브라우저가 만들어 준다)
    p256dh     TEXT         NOT NULL,
    auth       TEXT         NOT NULL,
    created_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX push_subscriptions_user_idx ON push_subscriptions (user_id);

-- 같은 알림을 두 번 보내지 않기 위한 기록 (아침 알림이 실수로 두 번 돌아도 한 번만 가게)
CREATE TABLE notification_log (
    user_id    BIGINT       NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    dedupe_key VARCHAR(200) NOT NULL,
    sent_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, dedupe_key)
);
