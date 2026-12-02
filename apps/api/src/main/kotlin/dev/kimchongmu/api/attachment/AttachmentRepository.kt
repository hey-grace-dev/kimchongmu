package dev.kimchongmu.api.attachment

import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.core.RowMapper
import org.springframework.stereotype.Repository
import java.time.OffsetDateTime

data class Attachment(
    val id: Long,
    val bookingId: Long,
    val tripId: Long,
    val fileKey: String,
    val fileName: String,
    val mime: String,
    val sizeBytes: Int,
    val uploadedBy: Long,
    val uploaderNickname: String,
    val createdAt: OffsetDateTime,
)

/** attachments 테이블. 여행 id는 bookings와 붙여 읽는다(권한 확인에 쓴다) */
@Repository
class AttachmentRepository(private val jdbc: JdbcTemplate) {

    private val select = """
        SELECT a.*, b.trip_id, u.nickname AS uploader_nickname
        FROM attachments a
        JOIN bookings b ON b.id = a.booking_id
        JOIN users u ON u.id = a.uploaded_by
    """.trimIndent()

    private val mapper = RowMapper { rs, _ ->
        Attachment(
            id = rs.getLong("id"),
            bookingId = rs.getLong("booking_id"),
            tripId = rs.getLong("trip_id"),
            fileKey = rs.getString("file_key"),
            fileName = rs.getString("file_name"),
            mime = rs.getString("mime"),
            sizeBytes = rs.getInt("size_bytes"),
            uploadedBy = rs.getLong("uploaded_by"),
            uploaderNickname = rs.getString("uploader_nickname"),
            createdAt = rs.getObject("created_at", OffsetDateTime::class.java),
        )
    }

    fun insert(bookingId: Long, fileKey: String, fileName: String, mime: String, sizeBytes: Int, uploadedBy: Long): Long =
        jdbc.queryForObject(
            """
            INSERT INTO attachments (booking_id, file_key, file_name, mime, size_bytes, uploaded_by)
            VALUES (?, ?, ?, ?, ?, ?) RETURNING id
            """.trimIndent(),
            Long::class.java,
            bookingId, fileKey, fileName, mime, sizeBytes, uploadedBy,
        )!!

    fun findById(id: Long): Attachment? = jdbc.query("$select WHERE a.id = ?", mapper, id).firstOrNull()

    fun countForBooking(bookingId: Long): Int =
        jdbc.queryForObject("SELECT count(*) FROM attachments WHERE booking_id = ?", Int::class.java, bookingId)!!

    /** 예약을 지울 때 함께 지울 파일 키들 (attachments 행은 ON DELETE CASCADE로 지워지지만 파일 내용은 따로) */
    fun fileKeysForBooking(bookingId: Long): List<String> =
        jdbc.queryForList("SELECT file_key FROM attachments WHERE booking_id = ?", String::class.java, bookingId)

    /** 여행의 모든 바우처, 예약별로 묶어서. 예약 목록에 붙일 때 쿼리 한 번으로 끝낸다 (N+1 방지) */
    fun listForTrip(tripId: Long): Map<Long, List<Attachment>> =
        jdbc.query("$select WHERE b.trip_id = ? ORDER BY a.created_at, a.id", mapper, tripId).groupBy { it.bookingId }

    fun listForBooking(bookingId: Long): List<Attachment> =
        jdbc.query("$select WHERE a.booking_id = ? ORDER BY a.created_at, a.id", mapper, bookingId)

    fun delete(id: Long) {
        jdbc.update("DELETE FROM attachments WHERE id = ?", id)
    }
}
