package dev.kimchongmu.api.trip

import com.fasterxml.jackson.databind.ObjectMapper
import dev.kimchongmu.api.auth.SESSION_COOKIE
import dev.kimchongmu.api.auth.SessionTokens
import dev.kimchongmu.api.user.UserRepository
import jakarta.servlet.http.Cookie
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.testcontainers.service.connection.ServiceConnection
import org.springframework.http.MediaType
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import org.testcontainers.containers.PostgreSQLContainer
import org.testcontainers.junit.jupiter.Container
import org.testcontainers.junit.jupiter.Testcontainers
import java.util.UUID
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** 여행 만들기 → 초대 링크 → 참여 흐름을 진짜 DB로 검증한다. */
@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class TripFlowTest(
    @Autowired private val mockMvc: MockMvc,
    @Autowired private val users: UserRepository,
    @Autowired private val tokens: SessionTokens,
    @Autowired private val json: ObjectMapper,
) {
    companion object {
        @Container
        @ServiceConnection
        @JvmStatic
        val postgres = PostgreSQLContainer("postgres:16-alpine")
    }

    /** 사용자를 하나 만들고, 그 사람으로 로그인된 쿠키를 돌려준다 */
    private fun loginAs(nickname: String): Cookie {
        val user = users.upsertByKakaoId("k-${UUID.randomUUID()}", nickname, null)
        return Cookie(SESSION_COOKIE, tokens.issue(user.id))
    }

    private fun createTrip(cookie: Cookie, body: String = """{"title":"홍콩 4인 여행","city":"홍콩","startDate":"2027-01-10","endDate":"2027-01-13","baseCurrency":"HKD"}"""): Map<*, *> {
        val res = mockMvc.post("/api/trips") {
            cookie(cookie)
            contentType = MediaType.APPLICATION_JSON
            content = body
        }.andExpect { status { isCreated() } }.andReturn().response
        return json.readValue(res.contentAsString, Map::class.java)
    }

    @Test
    fun `여행을 만들면 만든 사람이 총무가 되고 초대 코드가 생긴다`() {
        val organizer = loginAs("은혜")
        val trip = createTrip(organizer)

        assertEquals("홍콩 4인 여행", trip["title"])
        assertEquals("2027-01-10", trip["startDate"])
        assertEquals("organizer", trip["myRole"])
        val code = trip["inviteCode"] as String
        assertEquals(8, code.length)
        assertTrue(code.all { it in TripService.INVITE_ALPHABET })

        mockMvc.get("/api/trips") { cookie(organizer) }.andExpect {
            status { isOk() }
            jsonPath("$[0].title") { value("홍콩 4인 여행") }
            jsonPath("$[0].memberCount") { value(1) }
        }
    }

    @Test
    fun `로그인하지 않으면 여행을 만들 수 없다`() {
        mockMvc.post("/api/trips") {
            contentType = MediaType.APPLICATION_JSON
            content = """{"title":"몰래 만든 여행"}"""
        }.andExpect { status { isUnauthorized() } }
    }

    @Test
    fun `이름이 비었거나 날짜 순서가 틀리면 400`() {
        val me = loginAs("은혜")
        mockMvc.post("/api/trips") {
            cookie(me); contentType = MediaType.APPLICATION_JSON; content = """{"title":"  "}"""
        }.andExpect { status { isBadRequest() } }
        mockMvc.post("/api/trips") {
            cookie(me); contentType = MediaType.APPLICATION_JSON
            content = """{"title":"거꾸로 여행","startDate":"2027-01-13","endDate":"2027-01-10"}"""
        }.andExpect { status { isBadRequest() } }
    }

    @Test
    fun `멤버가 아니면 여행 상세를 볼 수 없다 (404)`() {
        val trip = createTrip(loginAs("은혜"))
        mockMvc.get("/api/trips/${trip["id"]}") { cookie(loginAs("모르는 사람")) }
            .andExpect { status { isNotFound() } }
    }

    @Test
    fun `초대 링크는 로그인 없이 미리보기되고, 참여하면 멤버가 된다`() {
        val trip = createTrip(loginAs("은혜"))
        val code = trip["inviteCode"] as String

        // 로그인 없이 미리보기: 여행 이름·총무·인원만 보이고 초대 코드는 다시 내주지 않는다
        mockMvc.get("/api/invites/$code").andExpect {
            status { isOk() }
            jsonPath("$.title") { value("홍콩 4인 여행") }
            jsonPath("$.organizerNickname") { value("은혜") }
            jsonPath("$.memberCount") { value(1) }
            jsonPath("$.inviteCode") { doesNotExist() }
        }

        val friend = loginAs("친구")
        // 두 번 눌러도 한 번만 들어간다
        repeat(2) {
            mockMvc.post("/api/invites/$code/join") { cookie(friend) }.andExpect {
                status { isOk() }
                jsonPath("$.tripId") { value(trip["id"]) }
            }
        }

        mockMvc.get("/api/trips/${trip["id"]}") { cookie(friend) }.andExpect {
            status { isOk() }
            jsonPath("$.myRole") { value("member") }
            jsonPath("$.members.length()") { value(2) }
            jsonPath("$.members[0].role") { value("organizer") } // 총무가 맨 앞
            jsonPath("$.members[1].nickname") { value("친구") }
        }
    }

    @Test
    fun `없는 초대 코드는 404, 참여는 로그인이 필요하다`() {
        mockMvc.get("/api/invites/NOPE1234").andExpect { status { isNotFound() } }
        val code = createTrip(loginAs("은혜"))["inviteCode"]
        mockMvc.post("/api/invites/$code/join").andExpect { status { isUnauthorized() } }
    }
}
