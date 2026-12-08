package dev.kimchongmu.api.place

import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.core.RowMapper
import org.springframework.stereotype.Repository
import java.time.OffsetDateTime

data class Place(
    val id: Long,
    val tripId: Long,
    val name: String,
    val address: String?,
    /** 현지어 주소 (택시 기사에게 보여주기). 당일 모드에서 크게 보여준다 */
    val localAddress: String?,
    /** 좌표 (장소 검색으로 골랐을 때). 지도에 핀을 찍는 데 쓴다 */
    val lat: Double?,
    val lng: Double?,
    val mapUrl: String?,
    val category: String?,
    /** 장소 검색으로 올렸을 때의 Google 장소 ID (사진용) */
    val googlePlaceId: String?,
    /** 사진이 없을 때 보여줄 이모지 (올린 사람이 고른다). 없으면 화면이 분류별 기본값을 쓴다 */
    val emoji: String?,
    val status: String,
    val addedBy: Long,
    val createdAt: OffsetDateTime,
)

data class Voter(val userId: Long, val nickname: String, val avatarUrl: String?)

/** 목록 한 줄: 장소 + 올린 사람 + 투표한 사람들 */
data class PlaceRow(val place: Place, val addedByNickname: String, val voters: List<Voter>)

/** places, votes 테이블을 읽고 쓴다. */
@Repository
class PlaceRepository(private val jdbc: JdbcTemplate) {

    private val placeMapper = RowMapper { rs, _ ->
        Place(
            id = rs.getLong("id"),
            tripId = rs.getLong("trip_id"),
            name = rs.getString("name"),
            address = rs.getString("address"),
            localAddress = rs.getString("local_address"),
            lat = (rs.getObject("lat") as Number?)?.toDouble(),
            lng = (rs.getObject("lng") as Number?)?.toDouble(),
            mapUrl = rs.getString("map_url"),
            category = rs.getString("category"),
            googlePlaceId = rs.getString("google_place_id"),
            emoji = rs.getString("emoji"),
            status = rs.getString("status"),
            addedBy = rs.getLong("added_by"),
            createdAt = rs.getObject("created_at", OffsetDateTime::class.java),
        )
    }

    fun insert(
        tripId: Long, name: String, address: String?, localAddress: String?, mapUrl: String?, category: String?, addedBy: Long,
        lat: Double? = null, lng: Double? = null, googlePlaceId: String? = null, emoji: String? = null,
    ): Long =
        jdbc.queryForObject(
            """
            INSERT INTO places (trip_id, name, address, local_address, map_url, category, added_by, lat, lng, google_place_id, emoji)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id
            """.trimIndent(),
            Long::class.java,
            tripId, name, address, localAddress, mapUrl, category, addedBy, lat, lng, googlePlaceId, emoji,
        )!!

    fun findById(id: Long): Place? =
        jdbc.query("SELECT * FROM places WHERE id = ?", placeMapper, id).firstOrNull()

    fun updateStatus(id: Long, status: String) {
        jdbc.update("UPDATE places SET status = ? WHERE id = ?", status, id)
    }

    fun updateEmoji(id: Long, emoji: String?) {
        jdbc.update("UPDATE places SET emoji = ? WHERE id = ?", emoji, id)
    }

    /** 장소를 지우면 votes는 ON DELETE CASCADE로 같이 지워진다 */
    fun delete(id: Long) {
        jdbc.update("DELETE FROM places WHERE id = ?", id)
    }

    /** 투표. 이미 했으면 아무것도 하지 않는다 (votes의 기본키가 중복을 막는다) */
    fun addVote(placeId: Long, userId: Long) {
        jdbc.update("INSERT INTO votes (place_id, user_id) VALUES (?, ?) ON CONFLICT DO NOTHING", placeId, userId)
    }

    fun removeVote(placeId: Long, userId: Long) {
        jdbc.update("DELETE FROM votes WHERE place_id = ? AND user_id = ?", placeId, userId)
    }

    /**
     * 여행의 장소 목록 + 각 장소에 투표한 사람들.
     * 장소마다 투표를 따로 조회하면 장소 수만큼 쿼리가 나간다(N+1 문제).
     * 그래서 장소 목록 1번, 그 여행의 투표 전체 1번, 이렇게 쿼리 2번으로 끝낸다.
     */
    fun listForTrip(tripId: Long): List<PlaceRow> {
        val places = jdbc.query(
            """
            SELECT p.*, u.nickname AS added_by_nickname
            FROM places p JOIN users u ON u.id = p.added_by
            WHERE p.trip_id = ?
            ORDER BY p.created_at
            """.trimIndent(),
            { rs, n -> placeMapper.mapRow(rs, n)!! to rs.getString("added_by_nickname") },
            tripId,
        )
        val votesByPlace = jdbc.query(
            """
            SELECT v.place_id, u.id, u.nickname, u.avatar_url
            FROM votes v
            JOIN places p ON p.id = v.place_id
            JOIN users u ON u.id = v.user_id
            WHERE p.trip_id = ?
            ORDER BY v.created_at
            """.trimIndent(),
            { rs, _ -> rs.getLong("place_id") to Voter(rs.getLong("id"), rs.getString("nickname"), rs.getString("avatar_url")) },
            tripId,
        ).groupBy({ it.first }, { it.second })

        return places.map { (place, nickname) -> PlaceRow(place, nickname, votesByPlace[place.id].orEmpty()) }
    }
}
