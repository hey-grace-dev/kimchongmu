package dev.kimchongmu.api.trip

import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.core.RowMapper
import org.springframework.stereotype.Repository
import java.time.LocalDate

data class Trip(
    val id: Long,
    val title: String,
    val city: String?,
    val startDate: LocalDate?,
    val endDate: LocalDate?,
    val baseCurrency: String,
    val inviteCode: String,
    val createdBy: Long,
    /** 목적지 좌표·나라. 목적지를 검색해서 골랐을 때만 있다 */
    val lat: Double? = null,
    val lng: Double? = null,
    val countryCode: String? = null,
    /** 표지 사진 파일 키 (stored_files). 없으면 null */
    val coverKey: String? = null,
)

/** 지난 여행 기록에 보여 줄 일정 한 줄 (장소면 이름·이모지·종류, 직접 적은 일정이면 제목만) */
data class MemoryStop(val tripId: Long, val name: String, val emoji: String?, val category: String?, val isPlace: Boolean)

data class Member(val userId: Long, val nickname: String, val avatarUrl: String?, val role: String)

data class TripListRow(val trip: Trip, val myRole: String, val memberCount: Int)

/** trips, trip_members 테이블을 읽고 쓴다. SQL을 직접 써서 어떤 쿼리가 나가는지 그대로 보이게 했다. */
@Repository
class TripRepository(private val jdbc: JdbcTemplate) {

    private val tripMapper = RowMapper { rs, _ ->
        Trip(
            id = rs.getLong("id"),
            title = rs.getString("title"),
            city = rs.getString("city"),
            startDate = rs.getObject("start_date", LocalDate::class.java),
            endDate = rs.getObject("end_date", LocalDate::class.java),
            baseCurrency = rs.getString("base_currency").trim(),
            inviteCode = rs.getString("invite_code"),
            createdBy = rs.getLong("created_by"),
            lat = (rs.getObject("lat") as Number?)?.toDouble(),
            lng = (rs.getObject("lng") as Number?)?.toDouble(),
            countryCode = rs.getString("country_code")?.trim(),
            coverKey = rs.getString("cover_key"),
        )
    }

    fun insert(
        title: String,
        city: String?,
        startDate: LocalDate?,
        endDate: LocalDate?,
        baseCurrency: String,
        inviteCode: String,
        createdBy: Long,
        lat: Double? = null,
        lng: Double? = null,
        countryCode: String? = null,
    ): Long =
        jdbc.queryForObject(
            """
            INSERT INTO trips (title, city, start_date, end_date, base_currency, invite_code, created_by, lat, lng, country_code)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id
            """.trimIndent(),
            Long::class.java,
            title, city, startDate, endDate, baseCurrency, inviteCode, createdBy, lat, lng, countryCode,
        )!!

    fun inviteCodeExists(code: String): Boolean =
        jdbc.queryForObject("SELECT EXISTS (SELECT 1 FROM trips WHERE invite_code = ?)", Boolean::class.java, code)!!

    /**
     * 멤버 추가. 이미 멤버면 아무것도 하지 않는다(ON CONFLICT DO NOTHING).
     * 초대 링크를 두 번 눌러도 멤버가 두 번 들어가지 않는 것을 DB의 기본키가 보장한다.
     * @return 새로 추가됐으면 true
     */
    fun addMember(tripId: Long, userId: Long, role: String): Boolean =
        jdbc.update(
            "INSERT INTO trip_members (trip_id, user_id, role) VALUES (?, ?, ?) ON CONFLICT DO NOTHING",
            tripId, userId, role,
        ) == 1

    fun findById(id: Long): Trip? =
        jdbc.query("SELECT * FROM trips WHERE id = ?", tripMapper, id).firstOrNull()

    /**
     * 여행 행을 잠그고 읽는다(트랜잭션이 끝날 때까지 같은 여행의 다른 잠금 요청은 기다린다).
     * 일정 순서처럼 여러 행을 한꺼번에 다시 매기는 작업을 여행마다 하나씩 실행하려고 쓴다.
     */
    fun lockForUpdate(id: Long): Trip =
        jdbc.query("SELECT * FROM trips WHERE id = ? FOR UPDATE", tripMapper, id).first()

    fun updateDates(id: Long, startDate: LocalDate, endDate: LocalDate) {
        jdbc.update("UPDATE trips SET start_date = ?, end_date = ? WHERE id = ?", startDate, endDate, id)
    }

    fun updateDestination(id: Long, city: String?, lat: Double?, lng: Double?, countryCode: String?) {
        jdbc.update("UPDATE trips SET city = ?, lat = ?, lng = ?, country_code = ? WHERE id = ?", city, lat, lng, countryCode, id)
    }

    /** 표지 사진 바꾸기. 크기는 업로드 상한(UploadGuard)이 저장소(DB·R2)와 관계없이 세려고 같이 둔다 */
    fun updateCover(id: Long, coverKey: String?, sizeBytes: Int?) {
        jdbc.update("UPDATE trips SET cover_key = ?, cover_size_bytes = ? WHERE id = ?", coverKey, sizeBytes, id)
    }

    /** 내가 속한 여행 중 날짜가 있는 여행의 일정 (날짜·순서대로). 지난 여행 기록 화면에서 쓴다 */
    fun memoryStops(userId: Long): List<MemoryStop> =
        jdbc.query(
            """
            SELECT i.trip_id, COALESCE(p.name, i.title) AS name, p.emoji, p.category, (p.id IS NOT NULL) AS is_place
            FROM itinerary_items i
            JOIN trip_members m ON m.trip_id = i.trip_id AND m.user_id = ?
            JOIN trips t ON t.id = i.trip_id AND t.end_date IS NOT NULL
            LEFT JOIN places p ON p.id = i.place_id
            ORDER BY i.trip_id, i.day_date, i.sort_order, i.id
            """.trimIndent(),
            { rs, _ ->
                MemoryStop(rs.getLong("trip_id"), rs.getString("name"), rs.getString("emoji"), rs.getString("category"), rs.getBoolean("is_place"))
            },
            userId,
        )

    fun findByInviteCode(code: String): Trip? =
        jdbc.query("SELECT * FROM trips WHERE invite_code = ?", tripMapper, code).firstOrNull()

    /** 이 사람의 역할('organizer' / 'member'). 멤버가 아니면 null */
    fun roleOf(tripId: Long, userId: Long): String? =
        jdbc.query(
            "SELECT role FROM trip_members WHERE trip_id = ? AND user_id = ?",
            { rs, _ -> rs.getString("role") },
            tripId, userId,
        ).firstOrNull()

    /** 멤버 목록. 총무가 먼저, 그다음 들어온 순서 */
    fun members(tripId: Long): List<Member> =
        jdbc.query(
            """
            SELECT u.id, u.nickname, u.avatar_url, m.role
            FROM trip_members m JOIN users u ON u.id = m.user_id
            WHERE m.trip_id = ?
            ORDER BY (m.role = 'organizer') DESC, m.joined_at
            """.trimIndent(),
            { rs, _ -> Member(rs.getLong("id"), rs.getString("nickname"), rs.getString("avatar_url"), rs.getString("role")) },
            tripId,
        )

    fun memberCount(tripId: Long): Int =
        jdbc.queryForObject("SELECT count(*) FROM trip_members WHERE trip_id = ?", Int::class.java, tripId)!!

    /** 내가 속한 여행 목록. 다가오는 여행이 위로, 날짜 없는 여행은 맨 아래 */
    fun listForUser(userId: Long): List<TripListRow> =
        jdbc.query(
            """
            SELECT t.*, m.role AS my_role,
                   (SELECT count(*) FROM trip_members x WHERE x.trip_id = t.id) AS member_count
            FROM trips t JOIN trip_members m ON m.trip_id = t.id AND m.user_id = ?
            ORDER BY t.start_date NULLS LAST, t.created_at DESC
            """.trimIndent(),
            { rs, n -> TripListRow(tripMapper.mapRow(rs, n)!!, rs.getString("my_role"), rs.getInt("member_count")) },
            userId,
        )

    /** 이 여행에 딸린 파일 키 (표지 사진 + 바우처). 여행을 지울 때 파일 내용도 지우려고 */
    fun fileKeys(tripId: Long): List<String> =
        jdbc.queryForList(
            """
            SELECT cover_key FROM trips WHERE id = ? AND cover_key IS NOT NULL
            UNION ALL
            SELECT a.file_key FROM attachments a JOIN bookings b ON b.id = a.booking_id WHERE b.trip_id = ?
            """.trimIndent(),
            String::class.java,
            tripId, tripId,
        )

    /**
     * 여행을 통째로 지운다. 후보·투표·일정·예약·지출·준비물·멤버는 DB가 함께 지운다(ON DELETE CASCADE).
     * 바우처·표지 사진 파일 내용은 키로만 이어져 있어(DB 또는 R2) 서비스가 [fileKeys]로 따로 지운다.
     */
    fun delete(tripId: Long) {
        jdbc.update("DELETE FROM trips WHERE id = ?", tripId)
    }

    /** 이 사람이 이 여행의 지출에 얽혀 있는지 (낸 사람이거나 나눠 낼 사람). 있으면 나가면 정산이 어긋난다 */
    fun hasExpenses(tripId: Long, userId: Long): Boolean =
        jdbc.queryForObject(
            """
            SELECT EXISTS (
                SELECT 1 FROM expenses e
                WHERE e.trip_id = ?
                  AND (e.payer_id = ? OR EXISTS (SELECT 1 FROM expense_shares s WHERE s.expense_id = e.id AND s.user_id = ?))
            )
            """.trimIndent(),
            Boolean::class.java,
            tripId, userId, userId,
        )!!

    /**
     * 멤버가 여행에서 나간다. 이 사람의 흔적 중 남기면 어색한 것만 정리한다.
     * - 투표는 지운다 (나간 사람 표가 계속 세지지 않게)
     * - 맡은 예약은 담당자 없음으로 (예약 자체는 남긴다)
     * - 개인 준비물은 지운다 (공용 준비물·올린 후보는 남긴다)
     */
    fun removeMember(tripId: Long, userId: Long) {
        jdbc.update("DELETE FROM votes WHERE user_id = ? AND place_id IN (SELECT id FROM places WHERE trip_id = ?)", userId, tripId)
        jdbc.update("UPDATE bookings SET assignee_id = NULL WHERE trip_id = ? AND assignee_id = ?", tripId, userId)
        jdbc.update("DELETE FROM checklist_items WHERE trip_id = ? AND owner_id = ?", tripId, userId)
        jdbc.update("DELETE FROM trip_members WHERE trip_id = ? AND user_id = ?", tripId, userId)
    }
}
