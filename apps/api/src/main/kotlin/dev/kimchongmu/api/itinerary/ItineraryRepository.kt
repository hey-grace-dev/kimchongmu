package dev.kimchongmu.api.itinerary

import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.core.RowMapper
import org.springframework.stereotype.Repository
import java.time.LocalDate
import java.time.LocalTime

/** 일정에 들어간 장소의 요약 (장소 없이 직접 적은 일정이면 null) */
data class ItineraryPlace(
    val id: Long,
    val name: String,
    val address: String?,
    val localAddress: String?,
    val mapUrl: String?,
    val category: String?,
    /** 좌표 (검색으로 올린 장소만 있다). 동선 지도에 핀·선을 그릴 때 쓴다 */
    val lat: Double?,
    val lng: Double?,
    /** Google 장소 ID (사진용). 직접 입력한 장소는 null */
    val googlePlaceId: String? = null,
    /** 사진이 없을 때 보여줄 이모지 */
    val emoji: String? = null,
)

/** 직접 적은 일정에 붙인 지도 위치 */
data class ItineraryLocation(val lat: Double, val lng: Double, val address: String?)

data class ItineraryItem(
    val id: Long,
    val tripId: Long,
    val dayDate: LocalDate,
    val sortOrder: Int,
    val startTime: LocalTime?,
    val memo: String?,
    val title: String?,
    val version: Int,
    val place: ItineraryPlace?,
    /** 직접 적은 일정의 지도 위치 (없으면 null). 장소 일정은 place의 좌표를 쓴다 */
    val location: ItineraryLocation? = null,
)

/** itinerary_items 테이블을 읽고 쓴다. 장소 정보는 places와 JOIN해서 한 번에 가져온다. */
@Repository
class ItineraryRepository(private val jdbc: JdbcTemplate) {

    private val mapper = RowMapper { rs, _ ->
        val placeId = rs.getLong("place_id").takeIf { !rs.wasNull() }
        ItineraryItem(
            id = rs.getLong("id"),
            tripId = rs.getLong("trip_id"),
            dayDate = rs.getObject("day_date", LocalDate::class.java),
            sortOrder = rs.getInt("sort_order"),
            startTime = rs.getObject("start_time", LocalTime::class.java),
            memo = rs.getString("memo"),
            title = rs.getString("title"),
            version = rs.getInt("version"),
            place = placeId?.let {
                ItineraryPlace(
                    it, rs.getString("p_name"), rs.getString("p_address"), rs.getString("p_local_address"),
                    rs.getString("p_map_url"), rs.getString("p_category"),
                    rs.getObject("p_lat") as Double?, rs.getObject("p_lng") as Double?,
                    rs.getString("p_google_place_id"), rs.getString("p_emoji"),
                )
            },
            location = (rs.getObject("lat") as Double?)?.let { lat ->
                (rs.getObject("lng") as Double?)?.let { lng -> ItineraryLocation(lat, lng, rs.getString("address")) }
            },
        )
    }

    private val select = """
        SELECT i.*, p.name AS p_name, p.address AS p_address, p.local_address AS p_local_address, p.map_url AS p_map_url, p.category AS p_category,
               p.lat AS p_lat, p.lng AS p_lng, p.google_place_id AS p_google_place_id, p.emoji AS p_emoji
        FROM itinerary_items i LEFT JOIN places p ON p.id = i.place_id
    """.trimIndent()

    fun listForTrip(tripId: Long): List<ItineraryItem> =
        jdbc.query("$select WHERE i.trip_id = ? ORDER BY i.day_date, i.sort_order, i.id", mapper, tripId)

    fun findById(id: Long): ItineraryItem? =
        jdbc.query("$select WHERE i.id = ?", mapper, id).firstOrNull()

    /** 그날 일정의 id를 순서대로 */
    fun dayItemIds(tripId: Long, day: LocalDate): List<Long> =
        jdbc.queryForList(
            "SELECT id FROM itinerary_items WHERE trip_id = ? AND day_date = ? ORDER BY sort_order, id",
            Long::class.java, tripId, day,
        )

    fun isScheduled(placeId: Long): Boolean =
        jdbc.queryForObject("SELECT EXISTS (SELECT 1 FROM itinerary_items WHERE place_id = ?)", Boolean::class.java, placeId)!!

    /** 그날의 맨 뒤에 넣는다 */
    fun insertAtEnd(tripId: Long, placeId: Long?, title: String?, day: LocalDate): Long =
        jdbc.queryForObject(
            """
            INSERT INTO itinerary_items (trip_id, place_id, title, day_date, sort_order)
            VALUES (?, ?, ?, ?, (SELECT COALESCE(MAX(sort_order) + 1, 0) FROM itinerary_items WHERE trip_id = ? AND day_date = ?))
            RETURNING id
            """.trimIndent(),
            Long::class.java, tripId, placeId, title, day, tripId, day,
        )!!

    /**
     * 날짜를 바꾸고 version을 올린다. 내가 본 version과 DB의 version이 다르면(그사이 누가 바꿈) 0을 돌려준다.
     * → 낙관적 잠금: 미리 잠그지 않고, 저장하는 순간 "내가 본 그대로인지" 확인한다.
     */
    fun moveToDay(id: Long, day: LocalDate, expectedVersion: Int): Int =
        jdbc.update(
            "UPDATE itinerary_items SET day_date = ?, version = version + 1 WHERE id = ? AND version = ?",
            day, id, expectedVersion,
        )

    fun updateDetails(id: Long, startTime: LocalTime?, memo: String?, title: String?, expectedVersion: Int): Int =
        jdbc.update(
            "UPDATE itinerary_items SET start_time = ?, memo = ?, title = ?, version = version + 1 WHERE id = ? AND version = ?",
            startTime, memo, title, id, expectedVersion,
        )

    /** 직접 적은 일정의 위치 바꾸기 (null이면 지움). version이 다르면 0 */
    fun updateLocation(id: Long, location: ItineraryLocation?, expectedVersion: Int): Int =
        jdbc.update(
            "UPDATE itinerary_items SET lat = ?, lng = ?, address = ?, version = version + 1 WHERE id = ? AND version = ?",
            location?.lat, location?.lng, location?.address, id, expectedVersion,
        )

    /** 주어진 순서대로 sort_order를 0, 1, 2 … 로 다시 매긴다 */
    fun setOrder(ids: List<Long>) {
        jdbc.batchUpdate(
            "UPDATE itinerary_items SET sort_order = ? WHERE id = ?",
            ids.mapIndexed { index, id -> arrayOf<Any>(index, id) },
        )
    }

    fun delete(id: Long) {
        jdbc.update("DELETE FROM itinerary_items WHERE id = ?", id)
    }

    /** 장소의 확정을 풀면 일정에서도 뺀다. 지운 일정 id (없으면 null) */
    fun deleteByPlace(placeId: Long): Long? =
        jdbc.queryForList("DELETE FROM itinerary_items WHERE place_id = ? RETURNING id", Long::class.java, placeId).firstOrNull()

    /** 여행 기간 밖에 있는 일정 수. 여행 날짜를 줄이기 전에 확인한다 */
    fun countOutside(tripId: Long, start: LocalDate, end: LocalDate): Int =
        jdbc.queryForObject(
            "SELECT count(*) FROM itinerary_items WHERE trip_id = ? AND (day_date < ? OR day_date > ?)",
            Int::class.java, tripId, start, end,
        )!!
}
