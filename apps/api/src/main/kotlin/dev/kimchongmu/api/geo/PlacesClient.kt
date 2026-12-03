package dev.kimchongmu.api.geo

import com.fasterxml.jackson.annotation.JsonIgnoreProperties
import org.springframework.beans.factory.annotation.Value
import org.springframework.stereotype.Component
import org.springframework.web.client.RestClient
import org.springframework.web.client.body

/** 자동완성 한 줄: "침사추이" / "홍콩" */
data class Suggestion(val placeId: String, val main: String, val secondary: String?)

/** 장소 정보 (Google 장소 하나) */
data class PlaceInfo(
    val placeId: String,
    val name: String,
    val address: String?,
    val lat: Double?,
    val lng: Double?,
    /** ISO 3166 두 글자 나라 코드 (HK, JP …) */
    val countryCode: String?,
    val mapsUri: String?,
    val primaryType: String?,
    /** 대표 사진의 이름 ("places/…/photos/…"). 사진 주소를 받을 때 쓴다. 사진이 없으면 null */
    val photoName: String? = null,
)

/**
 * 장소 검색 서비스. 서비스·컨트롤러는 이 인터페이스만 쓰고, 테스트에서는 가짜 구현으로 바꾼다.
 * 키가 없으면(enabled=false) 검색 기능을 끄고 화면은 직접 입력만 보여준다.
 */
interface PlacesClient {
    val enabled: Boolean
    fun autocomplete(input: String, sessionToken: String?, citiesOnly: Boolean, biasLat: Double?, biasLng: Double?): List<Suggestion>
    fun details(placeId: String, sessionToken: String?, languageCode: String): PlaceInfo?
    fun searchText(query: String, biasLat: Double?, biasLng: Double?, max: Int): List<PlaceInfo>

    /** 장소의 대표 사진 이름만 (사진 칸만 받는 가벼운 조회). 없으면 null */
    fun photoName(placeId: String): String? = null

    /** 사진 이름 → 브라우저가 바로 띄울 수 있는 이미지 주소 (키가 들어 있지 않은 googleusercontent 주소) */
    fun photoUri(photoName: String, maxWidthPx: Int): String? = null
}

/**
 * Google Places API (New). https://developers.google.com/maps/documentation/places/web-service
 * - 키(GOOGLE_PLACES_API_KEY)는 서버에만 둔다. 브라우저에 노출되면 남이 가져다 쓸 수 있다.
 * - X-Goog-FieldMask로 필요한 칸만 받는다. 받는 칸에 따라 요금 등급(Essentials/Pro/Enterprise)이 정해지므로
 *   평점·리뷰 같은 Enterprise 칸은 받지 않는다.
 * - 자동완성과 상세 조회에 같은 sessionToken을 쓰면 한 번의 "검색 세션"으로 묶여 자동완성 요금이 붙지 않는다.
 */
@Component
class GooglePlacesClient(
    builder: RestClient.Builder,
    @Value("\${app.google.places-api-key:}") private val apiKey: String,
) : PlacesClient {

    private val http = builder.baseUrl("https://places.googleapis.com/v1").build()

    override val enabled: Boolean get() = apiKey.isNotBlank()

    override fun autocomplete(
        input: String, sessionToken: String?, citiesOnly: Boolean, biasLat: Double?, biasLng: Double?,
    ): List<Suggestion> {
        val body = buildMap<String, Any> {
            put("input", input)
            put("languageCode", "ko")
            sessionToken?.let { put("sessionToken", it) }
            if (citiesOnly) put("includedPrimaryTypes", listOf("(cities)"))
            if (biasLat != null && biasLng != null) put("locationBias", circle(biasLat, biasLng, 30_000.0))
        }
        val res = http.post().uri("/places:autocomplete")
            .header("X-Goog-Api-Key", apiKey)
            .body(body)
            .retrieve().body<AutocompleteResponse>()
        return res?.suggestions.orEmpty().mapNotNull { s ->
            s.placePrediction?.let { p ->
                Suggestion(p.placeId, p.structuredFormat?.mainText?.text ?: p.text?.text ?: "", p.structuredFormat?.secondaryText?.text)
            }
        }
    }

    override fun details(placeId: String, sessionToken: String?, languageCode: String): PlaceInfo? =
        http.get()
            .uri { b ->
                b.path("/places/{id}").queryParam("languageCode", languageCode)
                    .apply { if (sessionToken != null) queryParam("sessionToken", sessionToken) }
                    .build(placeId)
            }
            .header("X-Goog-Api-Key", apiKey)
            .header("X-Goog-FieldMask", "id,displayName,formattedAddress,location,addressComponents,googleMapsUri,primaryType,photos")
            .retrieve().body<GPlace>()?.toInfo()

    // 사진 칸만 받는 상세 조회는 가장 싼 등급(IDs Only)이다
    override fun photoName(placeId: String): String? =
        http.get().uri("/places/{id}", placeId)
            .header("X-Goog-Api-Key", apiKey)
            .header("X-Goog-FieldMask", "photos")
            .retrieve().body<GPlace>()?.photos?.firstOrNull()?.name

    /**
     * 사진 한 장 = 요청 한 번(요금이 붙는다). 그래서 GeoService가 하루 동안 결과를 저장해 둔다.
     * skipHttpRedirect=true로 이미지 대신 이미지 주소(JSON)를 받아, 브라우저를 그 주소로 보낸다.
     */
    override fun photoUri(photoName: String, maxWidthPx: Int): String? {
        require(PHOTO_NAME.matches(photoName)) { "사진 이름 모양이 이상해요" }
        return http.get()
            // 이름에 "/"가 들어 있어 경로 변수로 넣으면 %2F로 바뀐다. 그래서 모양을 검사한 뒤 경로에 그대로 붙인다
            .uri { b -> b.path("/$photoName/media").queryParam("maxWidthPx", maxWidthPx).queryParam("skipHttpRedirect", true).build() }
            .header("X-Goog-Api-Key", apiKey)
            .retrieve().body<PhotoMedia>()?.photoUri
    }

    override fun searchText(query: String, biasLat: Double?, biasLng: Double?, max: Int): List<PlaceInfo> {
        val body = buildMap<String, Any> {
            put("textQuery", query)
            put("languageCode", "ko")
            put("maxResultCount", max)
            if (biasLat != null && biasLng != null) put("locationBias", circle(biasLat, biasLng, 30_000.0))
        }
        return http.post().uri("/places:searchText")
            .header("X-Goog-Api-Key", apiKey)
            .header(
                "X-Goog-FieldMask",
                "places.id,places.displayName,places.formattedAddress,places.location,places.googleMapsUri,places.primaryType,places.photos",
            )
            .body(body)
            .retrieve().body<SearchTextResponse>()
            ?.places.orEmpty().mapNotNull { it.toInfo() }
    }

    private companion object {
        val PHOTO_NAME = Regex("^places/[A-Za-z0-9_-]+/photos/[A-Za-z0-9_-]+$")
    }

    private fun circle(lat: Double, lng: Double, radius: Double) =
        mapOf("circle" to mapOf("center" to mapOf("latitude" to lat, "longitude" to lng), "radius" to radius))

    // --- Google 응답 모양 (필요한 칸만) ---
    @JsonIgnoreProperties(ignoreUnknown = true)
    private data class Text(val text: String?)

    @JsonIgnoreProperties(ignoreUnknown = true)
    private data class Structured(val mainText: Text?, val secondaryText: Text?)

    @JsonIgnoreProperties(ignoreUnknown = true)
    private data class Prediction(val placeId: String, val text: Text?, val structuredFormat: Structured?)

    @JsonIgnoreProperties(ignoreUnknown = true)
    private data class SuggestionDto(val placePrediction: Prediction?)

    @JsonIgnoreProperties(ignoreUnknown = true)
    private data class AutocompleteResponse(val suggestions: List<SuggestionDto>?)

    @JsonIgnoreProperties(ignoreUnknown = true)
    private data class LatLng(val latitude: Double?, val longitude: Double?)

    @JsonIgnoreProperties(ignoreUnknown = true)
    private data class Component(val shortText: String?, val types: List<String>?)

    @JsonIgnoreProperties(ignoreUnknown = true)
    private data class GPlace(
        val id: String?,
        val displayName: Text?,
        val formattedAddress: String?,
        val location: LatLng?,
        val addressComponents: List<Component>?,
        val googleMapsUri: String?,
        val primaryType: String?,
        val photos: List<Photo>? = null,
    ) {
        fun toInfo(): PlaceInfo? = id?.let {
            PlaceInfo(
                placeId = it,
                name = displayName?.text ?: formattedAddress ?: "",
                address = formattedAddress,
                lat = location?.latitude,
                lng = location?.longitude,
                countryCode = addressComponents?.firstOrNull { c -> c.types.orEmpty().contains("country") }?.shortText,
                mapsUri = googleMapsUri,
                primaryType = primaryType,
                photoName = photos?.firstOrNull()?.name,
            )
        }
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    private data class Photo(val name: String?)

    @JsonIgnoreProperties(ignoreUnknown = true)
    private data class PhotoMedia(val photoUri: String?)

    @JsonIgnoreProperties(ignoreUnknown = true)
    private data class SearchTextResponse(val places: List<GPlace>?)
}
