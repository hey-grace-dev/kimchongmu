-- 준비물 체크리스트
-- owner_id가 비어 있으면 공용(멤버 모두가 보고 체크), 있으면 그 사람만 보는 개인 준비물
CREATE TABLE checklist_items (
    id         BIGSERIAL PRIMARY KEY,
    trip_id    BIGINT       NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
    owner_id   BIGINT       REFERENCES users (id) ON DELETE CASCADE,
    title      VARCHAR(100) NOT NULL CHECK (btrim(title) <> ''),
    -- 공용 준비물은 누가 챙겼는지 보여준다 (개인 준비물은 본인만 체크하므로 쓰지 않는다)
    done_by    BIGINT       REFERENCES users (id) ON DELETE SET NULL,
    done       BOOLEAN      NOT NULL DEFAULT false,
    created_by BIGINT       NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX checklist_items_trip_idx ON checklist_items (trip_id, owner_id);
