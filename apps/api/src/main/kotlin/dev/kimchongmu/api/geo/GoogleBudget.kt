package dev.kimchongmu.api.geo

import org.springframework.beans.factory.annotation.Value
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Component
import org.springframework.web.bind.annotation.ResponseStatus

/** 구글 요금 종류. 무료 한도가 종류마다 달라 따로 센다 */
enum class GoogleSku(val key: String) {
    /** 사진 주소 받기 (Place Details Photos, 월 1,000번 무료) */
    PHOTO("photo"),

    /** 장소 상세 (Place Details Pro, 월 5,000번 무료) */
    DETAILS("details"),

    /** 현지어 주소 (Place Details Essentials, 월 10,000번 무료) */
    DETAILS_LOCAL("details_local"),

    /** 지도에서 찾기·추천 (Text Search Pro, 월 5,000번 무료) */
    SEARCH("search"),

    /** 입력하는 동안 추천 (Autocomplete, 월 10,000번 무료. 상세 조회로 끝나는 세션은 무료) */
    AUTOCOMPLETE("autocomplete"),
}

@ResponseStatus(HttpStatus.TOO_MANY_REQUESTS)
class GoogleLimitException : RuntimeException("오늘은 장소 검색을 많이 써서 잠시 쉬고 있어요. 이름을 직접 적어 주세요")

/**
 * 구글 장소 API 요금 지키기.
 * - 하루 상한: 요금 종류별로 하루에 부르는 횟수를 DB에 세고, 상한을 넘으면 부르지 않는다.
 *   기본값은 무료 한도(월)를 30으로 나눈 정도라 상한 안에서는 요금이 나가지 않는다. 사용자가 늘면 환경 변수로 올린다.
 * - 사진 주소 기억: 하루 동안 DB에 둔다 (서버가 다시 켜져도 유지).
 */
@Component
class GoogleBudget(
    private val jdbc: JdbcTemplate,
    @Value("\${app.google.daily-limit.photo:30}") photo: Int,
    @Value("\${app.google.daily-limit.details:150}") details: Int,
    @Value("\${app.google.daily-limit.details-local:300}") detailsLocal: Int,
    @Value("\${app.google.daily-limit.search:150}") search: Int,
    @Value("\${app.google.daily-limit.autocomplete:600}") autocomplete: Int,
) {
    private val limits = mapOf(
        GoogleSku.PHOTO to photo,
        GoogleSku.DETAILS to details,
        GoogleSku.DETAILS_LOCAL to detailsLocal,
        GoogleSku.SEARCH to search,
        GoogleSku.AUTOCOMPLETE to autocomplete,
    )

    /** 한 번 쓴다. 오늘(세계 표준시 기준) 상한 안이면 true. 동시에 불러도 DB가 하나씩 센다 */
    fun tryUse(sku: GoogleSku): Boolean {
        val used = jdbc.queryForObject(
            """
            INSERT INTO google_usage (day, sku, count) VALUES ((now() AT TIME ZONE 'UTC')::date, ?, 1)
            ON CONFLICT (day, sku) DO UPDATE SET count = google_usage.count + 1
            RETURNING count
            """.trimIndent(),
            Int::class.java,
            sku.key,
        ) ?: 0
        return used <= (limits[sku] ?: 0)
    }

    /** 오늘 쓴 횟수 (확인·테스트용) */
    fun usedToday(sku: GoogleSku): Int =
        jdbc.queryForList(
            "SELECT count FROM google_usage WHERE day = (now() AT TIME ZONE 'UTC')::date AND sku = ?",
            Int::class.java,
            sku.key,
        ).firstOrNull() ?: 0

    /** 하루 안에 받아 둔 사진 주소. 없거나 오래됐으면 null */
    fun cachedPhoto(placeId: String): String? =
        jdbc.queryForList(
            "SELECT photo_uri FROM google_photo_cache WHERE place_id = ? AND fetched_at > now() - INTERVAL '1 day'",
            String::class.java,
            placeId,
        ).firstOrNull()

    fun savePhoto(placeId: String, uri: String) {
        jdbc.update(
            """
            INSERT INTO google_photo_cache (place_id, photo_uri) VALUES (?, ?)
            ON CONFLICT (place_id) DO UPDATE SET photo_uri = EXCLUDED.photo_uri, fetched_at = now()
            """.trimIndent(),
            placeId, uri,
        )
    }
}
