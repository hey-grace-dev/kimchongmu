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
)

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
    ): Long =
        jdbc.queryForObject(
            """
            INSERT INTO trips (title, city, start_date, end_date, base_currency, invite_code, created_by)
            VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id
            """.trimIndent(),
            Long::class.java,
            title, city, startDate, endDate, baseCurrency, inviteCode, createdBy,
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
}
