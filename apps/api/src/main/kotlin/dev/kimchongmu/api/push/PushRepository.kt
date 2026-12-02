package dev.kimchongmu.api.push

import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Repository

@Repository
class PushRepository(private val jdbc: JdbcTemplate) {

    /** 같은 기기(주소)로 다시 구독하면 새 값으로 덮는다. 다른 사람이 같은 기기로 로그인해 켜면 그 사람 것으로 바뀐다 */
    fun save(userId: Long, target: PushTarget) {
        jdbc.update(
            """
            INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth) VALUES (?, ?, ?, ?)
            ON CONFLICT (endpoint) DO UPDATE SET user_id = EXCLUDED.user_id, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth
            """.trimIndent(),
            userId, target.endpoint, target.p256dh, target.auth,
        )
    }

    fun delete(userId: Long, endpoint: String) {
        jdbc.update("DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?", userId, endpoint)
    }

    fun deleteEndpoint(endpoint: String) {
        jdbc.update("DELETE FROM push_subscriptions WHERE endpoint = ?", endpoint)
    }

    fun targetsOf(userId: Long): List<PushTarget> =
        jdbc.query("SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ? ORDER BY id", { rs, _ ->
            PushTarget(rs.getString("endpoint"), rs.getString("p256dh"), rs.getString("auth"))
        }, userId)

    fun isSubscribed(userId: Long, endpoint: String): Boolean =
        jdbc.queryForObject(
            "SELECT EXISTS (SELECT 1 FROM push_subscriptions WHERE user_id = ? AND endpoint = ?)",
            Boolean::class.java, userId, endpoint,
        ) == true

    /** 이 알림을 처음 보내는 거면 true (기록을 남김), 이미 보낸 거면 false. 두 요청이 동시에 와도 DB가 하나만 통과시킨다 */
    fun markSent(userId: Long, dedupeKey: String): Boolean =
        jdbc.update(
            "INSERT INTO notification_log (user_id, dedupe_key) VALUES (?, ?) ON CONFLICT DO NOTHING",
            userId, dedupeKey,
        ) == 1

    /** 아침 알림 1: 담당자별 마감이 다가온(또는 지난) 할 일. 1주일 넘게 지난 건 그만 조른다 */
    fun dueTodos(today: java.time.LocalDate): List<DueTodo> =
        jdbc.query(
            """
            SELECT b.assignee_id, b.trip_id, t.title AS trip_title, b.title, b.due_date
            FROM bookings b JOIN trips t ON t.id = b.trip_id
            WHERE b.status = 'todo' AND b.assignee_id IS NOT NULL AND b.due_date IS NOT NULL
              AND b.due_date BETWEEN ? AND ?
              AND EXISTS (SELECT 1 FROM push_subscriptions s WHERE s.user_id = b.assignee_id)
            ORDER BY b.assignee_id, b.trip_id, b.due_date, b.id
            """.trimIndent(),
            { rs, _ ->
                DueTodo(
                    rs.getLong("assignee_id"), rs.getLong("trip_id"), rs.getString("trip_title"),
                    rs.getString("title"), rs.getObject("due_date", java.time.LocalDate::class.java),
                )
            },
            today.minusDays(7), today.plusDays(1),
        )

    /** 아침 알림 2: 1주일 안에 출발하는데 아직 안 끝난 예약이 있는 여행의 총무 */
    fun tripsMissingBookings(today: java.time.LocalDate): List<MissingBookings> =
        jdbc.query(
            """
            SELECT t.id AS trip_id, t.title, t.start_date, m.user_id AS organizer_id, COUNT(b.id) AS open_count
            FROM trips t
            JOIN trip_members m ON m.trip_id = t.id AND m.role = 'organizer'
            JOIN bookings b ON b.trip_id = t.id AND b.status = 'todo'
            WHERE t.start_date BETWEEN ? AND ?
              AND EXISTS (SELECT 1 FROM push_subscriptions s WHERE s.user_id = m.user_id)
            GROUP BY t.id, t.title, t.start_date, m.user_id
            ORDER BY t.id
            """.trimIndent(),
            { rs, _ ->
                MissingBookings(
                    rs.getLong("trip_id"), rs.getString("title"),
                    rs.getObject("start_date", java.time.LocalDate::class.java),
                    rs.getLong("organizer_id"), rs.getInt("open_count"),
                )
            },
            today, today.plusDays(7),
        )
}

data class DueTodo(val userId: Long, val tripId: Long, val tripTitle: String, val title: String, val dueDate: java.time.LocalDate)

data class MissingBookings(val tripId: Long, val tripTitle: String, val startDate: java.time.LocalDate, val organizerId: Long, val openCount: Int)
