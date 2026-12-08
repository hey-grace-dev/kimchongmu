package dev.kimchongmu.api.geo

import com.fasterxml.jackson.databind.ObjectMapper
import dev.kimchongmu.api.auth.SESSION_COOKIE
import dev.kimchongmu.api.auth.SessionTokens
import dev.kimchongmu.api.trip.TripRepository
import dev.kimchongmu.api.user.UserRepository
import jakarta.servlet.http.Cookie
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.context.TestConfiguration
import org.springframework.boot.testcontainers.service.connection.ServiceConnection
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Primary
import org.springframework.http.MediaType
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import org.testcontainers.containers.PostgreSQLContainer
import org.testcontainers.junit.jupiter.Container
import org.testcontainers.junit.jupiter.Testcontainers
import java.util.UUID
import java.util.concurrent.atomic.AtomicInteger
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

/** 장소 검색·추천을 가짜 Google로 검증한다 (진짜 Google을 부르지 않는다). */
@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class GeoFlowTest(
    @Autowired private val mockMvc: MockMvc,
    @Autowired private val users: UserRepository,
    @Autowired private val tokens: SessionTokens,
    @Autowired private val json: ObjectMapper,
    @Autowired private val trips: TripRepository,
    @Autowired private val places: PlacesClient,
    @Autowired private val jdbc: JdbcTemplate,
) {
    companion object {
        @Container
        @ServiceConnection
        @JvmStatic
        val postgres = PostgreSQLContainer("postgres:16-alpine")

        val detailCalls = AtomicInteger()
        val searchCalls = AtomicInteger()
        val photoNameCalls = AtomicInteger()
        val photoUriCalls = AtomicInteger()
        val HK = PlaceInfo("hk-dimsum", "딤섬집", "홍콩 침사추이 하노이 로드 18", 22.29, 114.17, "HK", "https://maps.google.com/?cid=1", "chinese_restaurant")
    }

    @TestConfiguration
    class FakeGoogle {
        @Bean
        @Primary
        fun fakePlaces() = object : PlacesClient {
            override val enabled = true
            override fun autocomplete(input: String, sessionToken: String?, citiesOnly: Boolean, biasLat: Double?, biasLng: Double?) =
                if (citiesOnly) listOf(Suggestion("hk-city", "홍콩", null)) else listOf(Suggestion("hk-dimsum", "딤섬집", "침사추이"))

            override fun details(placeId: String, sessionToken: String?, languageCode: String): PlaceInfo? {
                detailCalls.incrementAndGet()
                if (placeId != HK.placeId) return null
                return if (languageCode == "zh-HK") HK.copy(address = "香港九龍尖沙咀河內道18號") else HK
            }

            override fun searchText(query: String, biasLat: Double?, biasLng: Double?, max: Int): List<PlaceInfo> {
                searchCalls.incrementAndGet()
                return listOf(
                    PlaceInfo("peak", "빅토리아 피크", "홍콩", 22.27, 114.15, "HK", null, "tourist_attraction", photoName = "places/peak/photos/p1"),
                )
            }

            override fun photoName(placeId: String): String? {
                photoNameCalls.incrementAndGet()
                return if (placeId == HK.placeId) "places/hk-dimsum/photos/p1" else null
            }

            override fun photoUri(photoName: String, maxWidthPx: Int): String {
                photoUriCalls.incrementAndGet()
                return "https://lh3.googleusercontent.com/fake/${photoName.substringAfterLast('/')}-$maxWidthPx"
            }
        }
    }

    private fun login(): Cookie {
        val user = users.upsertByKakaoId("k-${UUID.randomUUID()}", "총무", null)
        return Cookie(SESSION_COOKIE, tokens.issue(user.id))
    }

    @Test
    fun `장소 상세는 나라 통화·현지어 주소·분류를 채우고, 같은 장소는 한 번만 Google에 묻는다`() {
        val me = login()
        mockMvc.get("/api/geo/status") { cookie(me) }.andExpect { jsonPath("$.enabled") { value(true) } }
        mockMvc.get("/api/geo/autocomplete?q=딤섬&session=s1") { cookie(me) }.andExpect {
            jsonPath("$[0].placeId") { value("hk-dimsum") }
            jsonPath("$[0].secondary") { value("침사추이") }
        }
        mockMvc.get("/api/geo/autocomplete?q=딤") { cookie(me) }.andExpect { jsonPath("$.length()") { value(0) } } // 한 글자는 묻지 않음

        val before = detailCalls.get()
        repeat(2) {
            mockMvc.get("/api/geo/places/hk-dimsum?session=s1") { cookie(me) }.andExpect {
                status { isOk() }
                jsonPath("$.currency") { value("HKD") }
                jsonPath("$.countryCode") { value("HK") }
                jsonPath("$.localAddress") { value("香港九龍尖沙咀河內道18號") }
                jsonPath("$.category") { value("food") }
            }
        }
        assertEquals(2, detailCalls.get() - before) // 한국어 1번 + 현지어 1번, 두 번째 조회는 캐시
        mockMvc.get("/api/geo/places/unknown") { cookie(me) }.andExpect { status { isNotFound() } }
        mockMvc.get("/api/geo/autocomplete?q=딤섬").andExpect { status { isUnauthorized() } }
    }

    @Test
    fun `목적지를 골라 만든 여행은 좌표·나라를 저장하고, 추천 명소는 멤버만 본다`() {
        val me = login()
        val trip = json.readValue(
            mockMvc.post("/api/trips") {
                cookie(me); contentType = MediaType.APPLICATION_JSON
                content = """{"title":"여행","city":"홍콩","baseCurrency":"HKD","lat":22.3,"lng":114.17,"countryCode":"hk"}"""
            }.andExpect {
                jsonPath("$.countryCode") { value("HK") }
                jsonPath("$.lat") { value(22.3) }
            }.andReturn().response.contentAsString,
            Map::class.java,
        )
        mockMvc.get("/api/trips/${trip["id"]}/recommendations") { cookie(me) }.andExpect {
            status { isOk() }
            jsonPath("$[0].name") { value("빅토리아 피크") }
            jsonPath("$[0].category") { value("sight") }
        }
        mockMvc.get("/api/trips/${trip["id"]}/recommendations") { cookie(login()) }.andExpect { status { isNotFound() } }
    }

    @Test
    fun `지도에서 찾기 - 여러 곳을 좌표와 함께 주고, 같은 검색어·같은 동네는 다시 묻지 않는다`() {
        val me = login()
        val before = searchCalls.get()
        repeat(2) {
            mockMvc.get("/api/geo/search?q=전망대&lat=22.281&lng=114.158") { cookie(me) }.andExpect {
                status { isOk() }
                jsonPath("$[0].placeId") { value("peak") }
                jsonPath("$[0].lat") { value(22.27) }
                jsonPath("$[0].currency") { value("HKD") }
                jsonPath("$[0].category") { value("sight") }
            }
        }
        // 0.003도(약 300m) 옮긴 곳은 같은 동네로 보고 저장해 둔 결과를 쓴다
        mockMvc.get("/api/geo/search?q=전망대&lat=22.283&lng=114.159") { cookie(me) }.andExpect { status { isOk() } }
        assertEquals(1, searchCalls.get() - before)
        mockMvc.get("/api/geo/search?q=전") { cookie(me) }.andExpect { jsonPath("$.length()") { value(0) } }
        mockMvc.get("/api/geo/search?q=전망대").andExpect { status { isUnauthorized() } }
    }

    @Test
    fun `장소 사진 - 사진 주소로 보내고 하루 동안 다시 묻지 않으며, 크게 보기도 같은 주소, 사진이 없으면 404`() {
        val me = login()
        // 검색 결과에 들어 있던 사진 이름은 기억해 두어 사진 이름을 따로 묻지 않는다
        mockMvc.get("/api/geo/search?q=사진 테스트") { cookie(me) }.andExpect { status { isOk() } }
        val names = photoNameCalls.get()
        val uris = photoUriCalls.get()
        repeat(2) {
            mockMvc.get("/api/geo/photo/peak") { cookie(me) }.andExpect {
                status { isFound() }
                header { string("Location", "https://lh3.googleusercontent.com/fake/p1-800") }
                header { string("Cache-Control", "max-age=86400, private") }
            }
        }
        assertEquals(names, photoNameCalls.get())
        assertEquals(1, photoUriCalls.get() - uris)

        // 크게 보기(예전 주소 ?size=large 포함)도 같은 사진 주소: 요금이 한 번 더 붙지 않는다
        mockMvc.get("/api/geo/photo/peak?size=large") { cookie(me) }.andExpect {
            status { isFound() }
            header { string("Location", "https://lh3.googleusercontent.com/fake/p1-800") }
        }
        assertEquals(1, photoUriCalls.get() - uris)

        // 처음 보는 장소는 사진 이름부터 가볍게 묻는다
        mockMvc.get("/api/geo/photo/hk-dimsum") { cookie(me) }.andExpect { status { isFound() } }
        mockMvc.get("/api/geo/photo/no-photo") { cookie(me) }.andExpect { status { isNotFound() } }
        mockMvc.get("/api/geo/photo/peak").andExpect { status { isUnauthorized() } }
    }

    @Test
    fun `검색으로 올린 후보는 Google 장소 ID를 저장해 목록·일정에 함께 준다`() {
        val me = login()
        val trip = json.readValue(
            mockMvc.post("/api/trips") {
                cookie(me); contentType = MediaType.APPLICATION_JSON
                content = """{"title":"사진 여행","baseCurrency":"KRW"}"""
            }.andReturn().response.contentAsString,
            Map::class.java,
        )
        mockMvc.post("/api/trips/${trip["id"]}/places") {
            cookie(me); contentType = MediaType.APPLICATION_JSON
            content = """{"name":"빅토리아 피크","googlePlaceId":"peak"}"""
        }.andExpect {
            status { isCreated() }
            jsonPath("$.googlePlaceId") { value("peak") }
        }
        mockMvc.post("/api/trips/${trip["id"]}/places") {
            cookie(me); contentType = MediaType.APPLICATION_JSON
            content = """{"name":"직접 적은 곳"}"""
        }
        mockMvc.get("/api/trips/${trip["id"]}/places") { cookie(me) }.andExpect {
            jsonPath("$[0].googlePlaceId") { value("peak") }
            jsonPath("$[1].googlePlaceId") { value(null) }
        }
    }

    @Test
    fun `키가 없으면 검색이 꺼져 있다 (503)`() {
        val disabled = object : PlacesClient {
            override val enabled = false
            override fun autocomplete(input: String, sessionToken: String?, citiesOnly: Boolean, biasLat: Double?, biasLng: Double?) = error("부르면 안 됨")
            override fun details(placeId: String, sessionToken: String?, languageCode: String) = error("부르면 안 됨")
            override fun searchText(query: String, biasLat: Double?, biasLng: Double?, max: Int) = error("부르면 안 됨")
        }
        val service = GeoService(disabled, trips, GoogleBudget(jdbc, 1, 1, 1, 1, 1))
        assertEquals(false, service.enabled)
        assertFailsWith<GeoDisabledException> { service.autocomplete("홍콩", null, true, null, null) }
    }

    @Test
    fun `하루 상한 - 넘으면 사진은 없음, 검색은 빈 목록, 상세는 429, 사진 주소는 DB에 하루 기억`() {
        jdbc.update("DELETE FROM google_usage")
        jdbc.update("DELETE FROM google_photo_cache")
        val budget = GoogleBudget(jdbc, 1, 1, 1, 1, 1)
        val service = GeoService(places, trips, budget)

        // 검색: 한 번은 된다 (결과에 든 사진 이름도 기억)
        assertEquals(true, service.search("상한 테스트 1", null, null).isNotEmpty())

        // 사진: 첫 장은 사고(DB에 기억), 두 번째 다른 장소는 상한이라 없음
        assertEquals("https://lh3.googleusercontent.com/fake/p1-800", service.photo("hk-dimsum"))
        assertEquals(null, service.photo("peak"))
        // 서버가 다시 켜진 것처럼 새 서비스(메모리 캐시 없음)로 물어도 DB에 기억한 주소를 쓴다 (구글을 부르지 않음)
        val calls = photoUriCalls.get()
        assertEquals("https://lh3.googleusercontent.com/fake/p1-800", GeoService(places, trips, budget).photo("hk-dimsum"))
        assertEquals(calls, photoUriCalls.get())

        // 검색: 다음 새 검색어는 상한이라 빈 목록 (빈 결과를 캐시에 넣지 않는다)
        assertEquals(true, service.search("상한 테스트 2", null, null).isEmpty())

        // 자동완성: 한 번은 되고, 다음은 빈 목록
        assertEquals(true, service.autocomplete("홍콩", null, true, null, null).isNotEmpty())
        assertEquals(true, service.autocomplete("홍콩", null, true, null, null).isEmpty())

        // 상세: 한 번은 되고, 다음 새 장소는 상한 예외(429)
        service.detail("hk-dimsum", null)
        assertFailsWith<GoogleLimitException> { service.detail("peak", null) }
        assertEquals(2, budget.usedToday(GoogleSku.DETAILS))
    }

    @Test
    fun `나라 통화와 분류 변환`() {
        assertEquals("JPY", GeoService.currencyOf("JP"))
        assertEquals("EUR", GeoService.currencyOf("FR"))
        assertEquals(null, GeoService.currencyOf(null))
        assertEquals("cafe", GeoService.categoryOf("coffee_shop"))
        assertEquals("shopping", GeoService.categoryOf("shopping_mall"))
        assertEquals("etc", GeoService.categoryOf("lodging"))
        assertEquals(null, GeoService.localLanguage("KR"))
    }
}
