package dev.kimchongmu.api.geo

import dev.kimchongmu.api.auth.AuthUser
import org.springframework.http.CacheControl
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import java.net.URI
import java.time.Duration

data class GeoStatusResponse(val enabled: Boolean)

data class SuggestionResponse(val placeId: String, val main: String, val secondary: String?)

data class PlaceDetailResponse(
    val placeId: String,
    val name: String,
    val address: String?,
    val localAddress: String?,
    val lat: Double?,
    val lng: Double?,
    val countryCode: String?,
    val currency: String?,
    val mapUrl: String?,
    val category: String,
)

/**
 * 장소 검색 API (Google Places를 서버가 대신 부른다 — 키를 브라우저에 노출하지 않으려고)
 * - GET /api/geo/status                          검색 기능이 켜져 있는지 (키가 없으면 false → 화면은 직접 입력만)
 * - GET /api/geo/autocomplete?q=&session=&kind=city|place&lat=&lng=   입력하는 동안 추천
 * - GET /api/geo/places/{placeId}?session=       고른 장소의 상세(주소·현지어 주소·좌표·나라 통화)
 * - GET /api/geo/search?q=&lat=&lng=             지도에서 찾기: 검색어에 맞는 장소 여러 곳(지도에 핀으로)
 * - GET /api/geo/photo/{placeId}                 장소 대표 사진 (사진 주소로 보낸다)
 * - GET /api/trips/{tripId}/recommendations      목적지 근처 가볼 만한 곳
 * 모두 로그인한 사람만 쓸 수 있다(무료 한도를 남이 쓰지 못하게).
 */
@RestController
class GeoController(private val geo: GeoService) {

    @GetMapping("/api/geo/status")
    fun status(user: AuthUser) = GeoStatusResponse(geo.enabled)

    @GetMapping("/api/geo/autocomplete")
    fun autocomplete(
        user: AuthUser,
        @RequestParam q: String,
        @RequestParam(required = false) session: String?,
        @RequestParam(defaultValue = "place") kind: String,
        @RequestParam(required = false) lat: Double?,
        @RequestParam(required = false) lng: Double?,
    ): List<SuggestionResponse> =
        geo.autocomplete(q, session?.take(64), kind == "city", lat, lng).map { SuggestionResponse(it.placeId, it.main, it.secondary) }

    @GetMapping("/api/geo/places/{placeId}")
    fun detail(user: AuthUser, @PathVariable placeId: String, @RequestParam(required = false) session: String?): PlaceDetailResponse =
        geo.detail(placeId.take(300), session?.take(64)).toResponse()

    @GetMapping("/api/geo/search")
    fun search(
        user: AuthUser,
        @RequestParam q: String,
        @RequestParam(required = false) lat: Double?,
        @RequestParam(required = false) lng: Double?,
    ): List<PlaceDetailResponse> = geo.search(q, lat, lng).map { it.toResponse() }

    /**
     * 장소 사진. 사진 주소로 보내(302) 브라우저가 Google에서 바로 받게 한다. 사진이 없으면 404 → 화면이 기본 이미지로.
     * 브라우저가 하루 동안 이 응답을 기억하므로, 같은 카드를 다시 열어도 다시 묻지 않는다.
     * size=large면 크게 보기용 큰 사진.
     */
    @GetMapping("/api/geo/photo/{placeId}")
    fun photo(user: AuthUser, @PathVariable placeId: String, @RequestParam(required = false) size: String?): ResponseEntity<Void> {
        val uri = geo.photo(placeId.take(300), large = size == "large") ?: return ResponseEntity.notFound().build()
        return ResponseEntity.status(HttpStatus.FOUND)
            .location(URI.create(uri))
            .cacheControl(CacheControl.maxAge(Duration.ofDays(1)).cachePrivate())
            .build()
    }

    @GetMapping("/api/trips/{tripId}/recommendations")
    fun recommendations(user: AuthUser, @PathVariable tripId: Long): List<PlaceDetailResponse> =
        geo.recommendations(tripId, user.id).map { it.toResponse() }
}

private fun PlaceDetail.toResponse() = PlaceDetailResponse(
    placeId = info.placeId,
    name = info.name,
    address = info.address,
    localAddress = localAddress,
    lat = info.lat,
    lng = info.lng,
    countryCode = info.countryCode,
    currency = currency,
    mapUrl = info.mapsUri,
    category = category,
)
