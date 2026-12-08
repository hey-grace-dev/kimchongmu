package dev.kimchongmu.api.geo

import dev.kimchongmu.api.common.NotFoundException
import dev.kimchongmu.api.trip.TripRepository
import dev.kimchongmu.api.trip.requireMember
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.web.bind.annotation.ResponseStatus
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.util.Currency
import java.util.Locale

@ResponseStatus(HttpStatus.SERVICE_UNAVAILABLE)
class GeoDisabledException : RuntimeException("장소 검색이 꺼져 있어요 (GOOGLE_PLACES_API_KEY 없음)")

/** 장소 상세 + 우리 앱에 맞게 바꾼 값들 */
data class PlaceDetail(
    val info: PlaceInfo,
    /** 그 나라 글자로 쓴 주소 (택시 기사에게). 한국이거나 못 구하면 null */
    val localAddress: String?,
    /** 나라의 통화 (HK → HKD). 여행 만들 때 정산 기준 통화를 미리 골라 준다 */
    val currency: String?,
    /** 우리 분류(food, cafe, sight, shopping, activity, etc) */
    val category: String,
)

/**
 * 장소 검색·추천. 로그인한 사람만 쓴다(컨트롤러의 AuthUser).
 * 같은 장소 상세·같은 도시 추천은 하루 동안 메모리에 저장해(캐시) Google에 다시 묻지 않는다.
 * 무료 한도를 아끼고, 같은 여행 멤버들이 같은 추천을 볼 때 빠르다.
 * Google을 부를 때마다 [GoogleBudget]의 하루 상한을 확인한다. 넘으면 사진은 없음(이모지), 검색·추천은 빈 목록,
 * 장소 상세는 429(직접 입력 안내)로 답한다. 상한에 걸린 결과는 캐시에 넣지 않아 다음 날 바로 다시 된다.
 */
@Service
class GeoService(private val places: PlacesClient, private val trips: TripRepository, private val budget: GoogleBudget) {

    private val clock: Clock = Clock.systemUTC()
    private val detailCache = TtlCache<String, PlaceDetail?>(Duration.ofDays(1), 1_000)
    private val recommendCache = TtlCache<String, List<PlaceDetail>>(Duration.ofDays(1), 300)
    private val searchCache = TtlCache<String, List<PlaceDetail>>(Duration.ofDays(1), 500)
    /** Google 장소 ID → 대표 사진 이름. 검색·추천·상세 결과에서 미리 알게 된 것을 모아 둔다 */
    private val photoNameCache = TtlCache<String, String?>(Duration.ofDays(1), 5_000)
    /** Google 장소 ID → 사진 주소. 사진 주소 받기는 요청마다 요금이 붙어서 하루 동안 다시 묻지 않는다 (DB에도 하루 기억) */
    private val photoCache = TtlCache<String, String>(Duration.ofDays(1), 5_000)

    val enabled: Boolean get() = places.enabled

    fun autocomplete(input: String, sessionToken: String?, citiesOnly: Boolean, lat: Double?, lng: Double?): List<Suggestion> {
        requireEnabled()
        val q = input.trim()
        if (q.length < 2) return emptyList() // 한 글자로는 너무 많이 나오고 요청만 늘어난다
        if (!budget.tryUse(GoogleSku.AUTOCOMPLETE)) return emptyList() // 상한을 넘으면 추천 없이 직접 입력
        return places.autocomplete(q.take(100), sessionToken, citiesOnly, lat, lng)
    }

    fun detail(placeId: String, sessionToken: String?): PlaceDetail {
        requireEnabled()
        return detailCache.getOrPut(placeId) { load(placeId, sessionToken) } ?: throw NotFoundException("장소를 찾을 수 없어요")
    }

    /**
     * 장소의 대표 사진 주소 (가로 [PHOTO_WIDTH]px 한 가지: 썸네일·크게 보기 모두). 사진이 없거나, 검색 기능이 꺼져 있거나,
     * 오늘 사진 상한을 넘었으면 null → 화면은 이모지·기본 이미지.
     * 메모리 → DB(하루) → Google 순서로 찾는다. 사진 이름을 이미 알면(검색·추천에서 본 장소) 바로, 모르면 사진 칸만 가볍게 조회한다.
     */
    fun photo(placeId: String): String? {
        if (!places.enabled) return null
        photoCache.get(placeId)?.let { return it }
        budget.cachedPhoto(placeId)?.let { return it.also { uri -> photoCache.put(placeId, uri) } }
        val name = runCatching { photoNameCache.getOrPut(placeId) { places.photoName(placeId) } }.getOrNull() ?: return null
        if (!budget.tryUse(GoogleSku.PHOTO)) return null
        val uri = runCatching { places.photoUri(name, PHOTO_WIDTH) }.getOrNull() ?: return null
        photoCache.put(placeId, uri)
        budget.savePhoto(placeId, uri)
        return uri
    }

    /** 결과에 들어 있던 사진 이름을 기억해 둔다 (나중에 사진을 띄울 때 한 번 덜 묻게) */
    private fun remember(infos: List<PlaceInfo>) {
        infos.forEach { info -> info.photoName?.let { name -> photoNameCache.getOrPut(info.placeId) { name } } }
    }

    /**
     * 지도에서 찾기: 검색어에 맞는 장소 여러 곳(최대 15)을 좌표와 함께. 지도 가운데(lat, lng) 근처를 먼저 보여준다.
     * 같은 검색어·같은 동네(좌표를 소수 둘째 자리, 약 1km로 반올림)는 하루 동안 다시 묻지 않는다.
     */
    fun search(input: String, lat: Double?, lng: Double?): List<PlaceDetail> {
        requireEnabled()
        val q = input.trim().take(100)
        if (q.length < 2) return emptyList()
        val near = if (lat != null && lng != null && lat in -90.0..90.0 && lng in -180.0..180.0) lat to lng else null
        val key = "$q|${near?.let { "%.2f,%.2f".format(Locale.ROOT, it.first, it.second) }}"
        return withinBudget {
            searchCache.getOrPut(key) {
                if (!budget.tryUse(GoogleSku.SEARCH)) throw GoogleLimitException()
                places.searchText(q, near?.first, near?.second, 15).also(::remember).map { info ->
                    PlaceDetail(info, localAddress = null, currency = currencyOf(info.countryCode), category = categoryOf(info.primaryType))
                }
            }
        }
    }

    /** 여행 목적지 근처 추천 명소. 목적지(좌표나 도시 이름)가 없으면 빈 목록 */
    fun recommendations(tripId: Long, userId: Long): List<PlaceDetail> {
        trips.requireMember(tripId, userId)
        requireEnabled()
        val trip = trips.findById(tripId)!!
        val city = trip.city?.takeIf { it.isNotBlank() } ?: return emptyList()
        val key = "$city|${trip.lat}|${trip.lng}"
        return withinBudget {
            recommendCache.getOrPut(key) {
                if (!budget.tryUse(GoogleSku.SEARCH)) throw GoogleLimitException()
                places.searchText("$city 가볼 만한 곳", trip.lat, trip.lng, 12).also(::remember).map { info ->
                    PlaceDetail(info, localAddress = null, currency = currencyOf(info.countryCode), category = categoryOf(info.primaryType))
                }
            }
        }
    }

    /** 상한에 걸리면 빈 목록 (캐시에 넣지 않는다) */
    private fun withinBudget(load: () -> List<PlaceDetail>): List<PlaceDetail> =
        try {
            load()
        } catch (_: GoogleLimitException) {
            emptyList()
        }

    private fun load(placeId: String, sessionToken: String?): PlaceDetail? {
        if (!budget.tryUse(GoogleSku.DETAILS)) throw GoogleLimitException()
        val info = places.details(placeId, sessionToken, "ko") ?: return null
        remember(listOf(info))
        val language = localLanguage(info.countryCode)
        // 현지어 주소는 같은 장소를 그 나라 말로 한 번 더 조회한다 (세션 밖이라 별도 요청: 주소만 받는 가벼운 등급)
        val local = language?.takeIf { budget.tryUse(GoogleSku.DETAILS_LOCAL) }?.let { runCatching { places.details(placeId, null, it)?.address }.getOrNull() }
        return PlaceDetail(info, local?.takeIf { it != info.address }, currencyOf(info.countryCode), categoryOf(info.primaryType))
    }

    private fun requireEnabled() {
        if (!places.enabled) throw GeoDisabledException()
    }

    companion object {
        /**
         * 사진 너비 한 가지. 썸네일과 크게 보기(휴대폰 화면 가득)를 같은 주소로 써서 사진 한 장에 요금이 한 번만 붙는다.
         * 휴대폰 화면 너비(약 400pt)의 2배라 크게 봐도 충분히 선명하다
         */
        const val PHOTO_WIDTH = 800

        /** 나라 코드 → 그 나라 통화. 자바 표준 라이브러리가 나라별 통화를 안다 */
        fun currencyOf(countryCode: String?): String? =
            countryCode?.let { runCatching { Currency.getInstance(Locale.of("", it)).currencyCode }.getOrNull() }

        /** 택시 기사에게 보여줄 주소의 언어. 한국이면 필요 없다 */
        private val LANGUAGES = mapOf(
            "HK" to "zh-HK", "MO" to "zh-HK", "TW" to "zh-TW", "CN" to "zh-CN", "JP" to "ja", "TH" to "th",
            "VN" to "vi", "ID" to "id", "MY" to "ms", "PH" to "en", "SG" to "en", "FR" to "fr", "DE" to "de",
            "IT" to "it", "ES" to "es", "PT" to "pt", "RU" to "ru", "TR" to "tr", "MN" to "mn", "KH" to "km",
            "LA" to "lo", "MM" to "my", "AE" to "ar", "GR" to "el", "CZ" to "cs", "NL" to "nl",
        )

        fun localLanguage(countryCode: String?): String? =
            if (countryCode == null || countryCode == "KR") null else LANGUAGES[countryCode] ?: "en"

        /** Google 장소 종류 → 우리 분류 */
        fun categoryOf(primaryType: String?): String = when {
            primaryType == null -> "etc"
            primaryType == "cafe" || primaryType.contains("coffee") || primaryType == "bakery" || primaryType.contains("dessert") -> "cafe"
            primaryType.contains("restaurant") || primaryType in setOf("food_court", "bar", "meal_takeaway", "pub") -> "food"
            primaryType.contains("store") || primaryType.contains("mall") || primaryType == "market" -> "shopping"
            primaryType in setOf("amusement_park", "aquarium", "zoo", "spa", "water_park", "bowling_alley", "ski_resort") -> "activity"
            primaryType.contains("attraction") || primaryType.contains("museum") || primaryType.contains("park") ||
                primaryType.contains("landmark") || primaryType in setOf("church", "hindu_temple", "place_of_worship", "observation_deck", "historical_place") -> "sight"
            else -> "etc"
        }
    }

    /** 아주 작은 만료 캐시. 오래된 것부터 지워 크기를 넘지 않게 한다 (서버 한 대라 메모리로 충분) */
    private inner class TtlCache<K, V>(private val ttl: Duration, private val maxSize: Int) {
        private val map = object : LinkedHashMap<K, Pair<Instant, V>>(16, 0.75f, true) {
            override fun removeEldestEntry(eldest: MutableMap.MutableEntry<K, Pair<Instant, V>>?) = size > maxSize
        }

        /**
         * 캐시에 있으면 그대로, 없으면 load()로 불러와 넣는다.
         * Google을 부르는 동안에는 잠그지 않는다(동시에 여러 사람이 검색해도 줄 서지 않게).
         * 같은 키를 동시에 두 번 불러올 수는 있지만, 결과가 같아서 문제없다.
         */
        fun get(key: K): V? = synchronized(map) {
            map[key]?.takeIf { (at, _) -> Duration.between(at, clock.instant()) < ttl }?.second
        }

        fun put(key: K, value: V) {
            synchronized(map) { map[key] = clock.instant() to value }
        }

        fun getOrPut(key: K, load: () -> V): V {
            synchronized(map) {
                map[key]?.let { (at, v) -> if (Duration.between(at, clock.instant()) < ttl) return v }
            }
            val value = load()
            synchronized(map) { map[key] = clock.instant() to value }
            return value
        }
    }
}
