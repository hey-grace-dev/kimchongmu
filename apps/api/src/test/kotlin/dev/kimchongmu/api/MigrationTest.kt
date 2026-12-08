package dev.kimchongmu.api

import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.testcontainers.service.connection.ServiceConnection
import org.springframework.jdbc.core.JdbcTemplate
import org.testcontainers.containers.PostgreSQLContainer
import org.testcontainers.junit.jupiter.Container
import org.testcontainers.junit.jupiter.Testcontainers
import kotlin.test.assertEquals

/** 실제 PostgreSQL에 Flyway 마이그레이션이 적용되는지 확인한다. CI에서 Docker로 실행된다. */
@SpringBootTest
@Testcontainers
class MigrationTest(@Autowired private val jdbc: JdbcTemplate) {

    companion object {
        @Container
        @ServiceConnection
        @JvmStatic
        val postgres = PostgreSQLContainer("postgres:16-alpine")
    }

    @Test
    fun `마이그레이션으로 테이블 14개가 모두 생성된다`() {
        val tables = jdbc.queryForList(
            "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name <> 'flyway_schema_history'",
            String::class.java,
        ).toSet()

        assertEquals(
            setOf(
                "users", "trips", "trip_members", "places", "votes",
                "itinerary_items", "bookings", "attachments", "expenses", "expense_shares",
                "stored_files", // V4: 바우처 파일 내용
                "push_subscriptions", "notification_log", // V7: 웹 푸시 알림
                "checklist_items", // V8: 준비물
                "google_photo_cache", // V13: 사진 주소 하루 기억
                "google_usage", // V13: 구글 호출 하루 상한
            ),
            tables,
        )
    }

    @Test
    fun `같은 사람이 같은 장소에 두 번 투표할 수 없다`() {
        val userId = jdbc.queryForObject(
            "INSERT INTO users (kakao_id, nickname) VALUES ('k-vote', '은혜') RETURNING id", Long::class.javaObjectType,
        )!!
        val tripId = jdbc.queryForObject(
            "INSERT INTO trips (title, invite_code, created_by) VALUES ('홍콩', 'VOTE01', ?) RETURNING id",
            Long::class.javaObjectType, userId,
        )!!
        val placeId = jdbc.queryForObject(
            "INSERT INTO places (trip_id, name, added_by) VALUES (?, '침사추이', ?) RETURNING id",
            Long::class.javaObjectType, tripId, userId,
        )!!

        jdbc.update("INSERT INTO votes (place_id, user_id) VALUES (?, ?)", placeId, userId)
        val inserted = jdbc.update(
            "INSERT INTO votes (place_id, user_id) VALUES (?, ?) ON CONFLICT DO NOTHING", placeId, userId,
        )
        assertEquals(0, inserted)
    }
}
