package dev.kimchongmu.api.booking

import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.core.RowMapper
import org.springframework.stereotype.Repository
import java.time.LocalDate
import java.time.OffsetDateTime

data class Assignee(val userId: Long, val nickname: String, val avatarUrl: String?)

data class Booking(
    val id: Long,
    val tripId: Long,
    val title: String,
    val type: String,
    val status: String,
    val assignee: Assignee?,
    val dueDate: LocalDate?,
    val memo: String?,
    val createdBy: Long?,
    val createdAt: OffsetDateTime,
)

/** 저장할 값. 만들기·고치기에 함께 쓴다 */
data class BookingFields(
    val title: String,
    val type: String,
    val assigneeId: Long?,
    val dueDate: LocalDate?,
    val memo: String?,
)

/** bookings 테이블을 읽고 쓴다. 담당자 이름·사진은 users와 한 번에 붙여 읽는다(LEFT JOIN: 담당자가 없을 수 있음) */
@Repository
class BookingRepository(private val jdbc: JdbcTemplate) {

    private val select = """
        SELECT b.*, u.nickname AS assignee_nickname, u.avatar_url AS assignee_avatar
        FROM bookings b LEFT JOIN users u ON u.id = b.assignee_id
    """.trimIndent()

    private val mapper = RowMapper { rs, _ ->
        val assigneeId = rs.getObject("assignee_id") as Number?
        Booking(
            id = rs.getLong("id"),
            tripId = rs.getLong("trip_id"),
            title = rs.getString("title"),
            type = rs.getString("type"),
            status = rs.getString("status"),
            assignee = assigneeId?.let {
                Assignee(it.toLong(), rs.getString("assignee_nickname"), rs.getString("assignee_avatar"))
            },
            dueDate = rs.getObject("due_date", LocalDate::class.java),
            memo = rs.getString("memo"),
            createdBy = (rs.getObject("created_by") as Number?)?.toLong(),
            createdAt = rs.getObject("created_at", OffsetDateTime::class.java),
        )
    }

    fun insert(tripId: Long, f: BookingFields, createdBy: Long): Long =
        jdbc.queryForObject(
            """
            INSERT INTO bookings (trip_id, title, type, assignee_id, due_date, memo, created_by)
            VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id
            """.trimIndent(),
            Long::class.java,
            tripId, f.title, f.type, f.assigneeId, f.dueDate, f.memo, createdBy,
        )!!

    fun update(id: Long, f: BookingFields) {
        jdbc.update(
            "UPDATE bookings SET title = ?, type = ?, assignee_id = ?, due_date = ?, memo = ? WHERE id = ?",
            f.title, f.type, f.assigneeId, f.dueDate, f.memo, id,
        )
    }

    fun updateStatus(id: Long, status: String) {
        jdbc.update("UPDATE bookings SET status = ? WHERE id = ?", status, id)
    }

    fun delete(id: Long) {
        jdbc.update("DELETE FROM bookings WHERE id = ?", id)
    }

    fun findById(id: Long): Booking? = jdbc.query("$select WHERE b.id = ?", mapper, id).firstOrNull()

    /**
     * 여행의 예약·할 일 목록.
     * 남은 것(todo)이 위, 그 안에서는 마감일이 가까운 순(마감일 없는 것은 아래), 같으면 먼저 만든 순.
     */
    fun listForTrip(tripId: Long): List<Booking> =
        jdbc.query(
            "$select WHERE b.trip_id = ? ORDER BY (b.status = 'booked'), b.due_date NULLS LAST, b.created_at, b.id",
            mapper,
            tripId,
        )
}
