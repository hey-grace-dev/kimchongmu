-- 김총무 초기 스키마 (기획서 "데이터 모델" 기준)
-- 금액은 통화의 최소 단위 정수(원, 센트 등)로 저장한다.

CREATE TABLE users (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    kakao_id    VARCHAR(64)  NOT NULL UNIQUE,
    nickname    VARCHAR(50)  NOT NULL,
    avatar_url  TEXT,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE trips (
    id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    title          VARCHAR(100) NOT NULL,
    city           VARCHAR(100),
    start_date     DATE,
    end_date       DATE,
    base_currency  CHAR(3)      NOT NULL DEFAULT 'KRW',
    invite_code    VARCHAR(16)  NOT NULL UNIQUE,
    created_by     BIGINT       NOT NULL REFERENCES users (id),
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT trips_dates_ck CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date)
);

CREATE TABLE trip_members (
    trip_id    BIGINT      NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
    user_id    BIGINT      NOT NULL REFERENCES users (id),
    role       VARCHAR(16) NOT NULL CHECK (role IN ('organizer', 'member')),
    joined_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (trip_id, user_id)
);

CREATE TABLE places (
    id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    trip_id        BIGINT       NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
    name           VARCHAR(200) NOT NULL,
    address        TEXT,
    local_address  TEXT,
    lat            DOUBLE PRECISION,
    lng            DOUBLE PRECISION,
    map_url        TEXT,
    category       VARCHAR(32),
    added_by       BIGINT       NOT NULL REFERENCES users (id),
    status         VARCHAR(16)  NOT NULL DEFAULT 'candidate'
                   CHECK (status IN ('candidate', 'confirmed', 'dropped')),
    vote_deadline  TIMESTAMPTZ,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX places_trip_idx ON places (trip_id, status);

CREATE TABLE votes (
    place_id    BIGINT      NOT NULL REFERENCES places (id) ON DELETE CASCADE,
    user_id     BIGINT      NOT NULL REFERENCES users (id),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (place_id, user_id)
);

CREATE TABLE itinerary_items (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    trip_id     BIGINT  NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
    place_id    BIGINT  REFERENCES places (id) ON DELETE SET NULL,
    day_date    DATE    NOT NULL,
    sort_order  INT     NOT NULL,
    start_time  TIME,
    memo        TEXT,
    version     INT     NOT NULL DEFAULT 0
);
CREATE INDEX itinerary_trip_day_idx ON itinerary_items (trip_id, day_date, sort_order);

CREATE TABLE bookings (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    trip_id      BIGINT       NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
    title        VARCHAR(200) NOT NULL,
    type         VARCHAR(16)  NOT NULL CHECK (type IN ('flight', 'stay', 'ticket', 'etc')),
    assignee_id  BIGINT       REFERENCES users (id),
    status       VARCHAR(16)  NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'booked')),
    due_date     DATE,
    memo         TEXT
);
CREATE INDEX bookings_trip_idx ON bookings (trip_id);

CREATE TABLE attachments (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    booking_id   BIGINT       NOT NULL REFERENCES bookings (id) ON DELETE CASCADE,
    file_key     TEXT         NOT NULL,
    file_name    VARCHAR(255) NOT NULL,
    mime         VARCHAR(100) NOT NULL,
    uploaded_by  BIGINT       NOT NULL REFERENCES users (id),
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE expenses (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    trip_id    BIGINT        NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
    payer_id   BIGINT        NOT NULL REFERENCES users (id),
    amount     BIGINT        NOT NULL CHECK (amount > 0),
    currency   CHAR(3)       NOT NULL,
    krw_rate   NUMERIC(18, 8) NOT NULL,
    title      VARCHAR(200)  NOT NULL,
    spent_at   TIMESTAMPTZ   NOT NULL DEFAULT now()
);
CREATE INDEX expenses_trip_idx ON expenses (trip_id);

CREATE TABLE expense_shares (
    expense_id    BIGINT NOT NULL REFERENCES expenses (id) ON DELETE CASCADE,
    user_id       BIGINT NOT NULL REFERENCES users (id),
    share_amount  BIGINT NOT NULL CHECK (share_amount >= 0),
    PRIMARY KEY (expense_id, user_id)
);
