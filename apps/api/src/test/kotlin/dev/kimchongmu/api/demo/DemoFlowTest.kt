package dev.kimchongmu.api.demo

import com.fasterxml.jackson.databind.ObjectMapper
import dev.kimchongmu.api.auth.SESSION_COOKIE
import jakarta.servlet.http.Cookie
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.testcontainers.service.connection.ServiceConnection
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import org.testcontainers.containers.PostgreSQLContainer
import org.testcontainers.junit.jupiter.Container
import org.testcontainers.junit.jupiter.Testcontainers
import java.util.Base64
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** 로그인 없이 둘러보기: 방문자마다 채워진 데모 여행이 생기고, 하루 지나면 지워지고, 하루 상한이 있다 */
@SpringBootTest(properties = ["app.demo.daily-limit=6"])
@AutoConfigureMockMvc
@Testcontainers
class DemoFlowTest(
    @Autowired private val mockMvc: MockMvc,
    @Autowired private val jdbc: JdbcTemplate,
    @Autowired private val json: ObjectMapper,
) {
    companion object {
        @Container
        @ServiceConnection
        @JvmStatic
        val postgres = PostgreSQLContainer("postgres:16-alpine")
    }

    /** 테스트끼리 하루 상한을 나눠 쓰지 않게, 앞 테스트가 만든 데모는 "오래된 것"으로 돌려 둔다 */
    @BeforeEach
    fun resetDailyCount() {
        jdbc.update("UPDATE users SET created_at = now() - interval '2 days' WHERE kakao_id LIKE 'demo:%'")
    }

    private fun start(): Pair<Cookie, Long> {
        val res = mockMvc.post("/api/auth/demo") { header(DEMO_HEADER, DEMO_HEADER_VALUE) }.andExpect { status { isOk() } }.andReturn().response
        val cookie = res.getCookie(SESSION_COOKIE)!!
        assertTrue(cookie.isHttpOnly)
        assertEquals(DEMO_TTL.seconds.toInt(), cookie.maxAge)
        // 토큰 자체도 하루 뒤 만료 (쿠키만 하루고 토큰은 30일이면, 쿠키를 복사해 두고 계속 쓸 수 있다)
        val payload = json.readTree(Base64.getUrlDecoder().decode(cookie.value.split(".")[1]))
        assertEquals(DEMO_TTL.seconds, payload["exp"].asLong() - payload["iat"].asLong())
        return cookie to json.readTree(res.contentAsString)["tripId"].asLong()
    }

    @Test
    fun `둘러보기를 누르면 총무 민지로 로그인되고 여행이 채워져 있다`() {
        val (cookie, tripId) = start()

        mockMvc.get("/api/auth/session") { cookie(cookie) }.andExpect {
            jsonPath("$.user.nickname") { value("민지") }
            jsonPath("$.user.demo") { value(true) }
        }
        mockMvc.get("/api/trips/$tripId") { cookie(cookie) }.andExpect {
            status { isOk() }
            jsonPath("$.myRole") { value("organizer") }
            jsonPath("$.members.length()") { value(4) }
        }
        mockMvc.get("/api/trips/$tripId/places") { cookie(cookie) }.andExpect { jsonPath("$.length()") { value(8) } }
        mockMvc.get("/api/trips/$tripId/itinerary") { cookie(cookie) }.andExpect { jsonPath("$.length()") { value(6) } }
        mockMvc.get("/api/trips/$tripId/bookings") { cookie(cookie) }.andExpect { jsonPath("$.length()") { value(5) } }
        mockMvc.get("/api/trips/$tripId/settlement") { cookie(cookie) }.andExpect { jsonPath("$.transfers.length()") { value(3) } }

        // 다른 방문자는 다른 여행 (서로의 데이터를 볼 수 없다)
        val (other, otherTrip) = start()
        assertTrue(otherTrip != tripId)
        mockMvc.get("/api/trips/$tripId") { cookie(other) }.andExpect { status { isNotFound() } }
    }

    @Test
    fun `하루 지난 데모 여행과 사용자는 다음 둘러보기 때 지워진다`() {
        val (_, oldTrip) = start()
        jdbc.update("UPDATE trips SET created_at = now() - interval '2 days' WHERE id = ?", oldTrip)
        jdbc.update(
            "UPDATE users SET created_at = now() - interval '2 days' WHERE id IN (SELECT user_id FROM trip_members WHERE trip_id = ?)",
            oldTrip,
        )
        val oldUsers = jdbc.queryForList("SELECT user_id FROM trip_members WHERE trip_id = ?", Long::class.java, oldTrip)

        start()

        assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM trips WHERE id = ?", Int::class.java, oldTrip))
        assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM users WHERE id = ANY(?)", Int::class.java, oldUsers.toTypedArray()))
        // 실제 사용자는 건드리지 않는다
        jdbc.update("INSERT INTO users (kakao_id, nickname, created_at) VALUES ('kakao-real', '진짜', now() - interval '9 days')")
        start()
        assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM users WHERE kakao_id = 'kakao-real'", Int::class.java))
    }

    @Test
    fun `우리 화면의 표시 헤더가 없으면 403 (다른 사이트가 몰래 둘러보기로 로그인시키지 못하게)`() {
        mockMvc.post("/api/auth/demo").andExpect { status { isForbidden() } }
        mockMvc.post("/api/auth/demo") { header(DEMO_HEADER, "x") }.andExpect { status { isForbidden() } }
    }

    @Test
    fun `하루 상한을 넘으면 429`() {
        var limited = false
        repeat(10) {
            val status = mockMvc.post("/api/auth/demo") { header(DEMO_HEADER, DEMO_HEADER_VALUE) }.andReturn().response.status
            if (status == 429) limited = true
        }
        assertTrue(limited, "하루 상한(6)을 넘으면 막혀야 함")
    }
}
