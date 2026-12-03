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
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.delete
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import org.springframework.test.web.servlet.put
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
    @Autowired private val jdbc: JdbcTemplate,
) {
    companion object {
        @Container
        @ServiceConnection
        @JvmStatic
        val postgres = PostgreSQLContainer("postgres:16-alpine")
    }

    /** 사용자를 하나 만들고, 그 사람으로 로그인된 쿠키를 돌려준다 */
    private fun loginAs(nickname: String): Cookie = loginUser(nickname).second

    /** 사용자 id와 로그인 쿠키를 같이 돌려준다 (지출에 사람을 넣을 때 id가 필요하다) */
    private fun loginUser(nickname: String): Pair<Long, Cookie> {
        val user = users.upsertByKakaoId("k-${UUID.randomUUID()}", nickname, null)
        return user.id to Cookie(SESSION_COOKIE, tokens.issue(user.id))
    }

    private fun join(cookie: Cookie, trip: Map<*, *>) {
        mockMvc.post("/api/invites/${trip["inviteCode"]}/join") { cookie(cookie) }.andExpect { status { isOk() } }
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
            jsonPath("$[0].inviteCode") { value(code) }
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

    @Test
    fun `총무가 여행을 삭제하면 모두에게서 사라지고 바우처 파일 내용도 지워진다`() {
        val organizer = loginAs("은혜")
        val friend = loginAs("친구")
        val trip = createTrip(organizer)
        val id = (trip["id"] as Number).toLong()
        join(friend, trip)

        // 바우처 파일이 하나 있는 예약 (파일 내용은 stored_files에 따로 저장된다)
        val ownerId = jdbc.queryForObject("SELECT created_by FROM trips WHERE id = ?", Long::class.java, id)!!
        val bookingId = jdbc.queryForObject(
            "INSERT INTO bookings (trip_id, title, type, created_by) VALUES (?, '호텔', 'stay', ?) RETURNING id",
            Long::class.java, id, ownerId,
        )!!
        val key = "test-${UUID.randomUUID()}"
        jdbc.update("INSERT INTO stored_files (file_key, content, size_bytes) VALUES (?, ?, 3)", key, byteArrayOf(1, 2, 3))
        jdbc.update(
            "INSERT INTO attachments (booking_id, file_key, file_name, mime, uploaded_by) VALUES (?, ?, 'v.pdf', 'application/pdf', ?)",
            bookingId, key, ownerId,
        )

        // 멤버는 지울 수 없다
        mockMvc.delete("/api/trips/$id") { cookie(friend) }.andExpect { status { isForbidden() } }

        mockMvc.delete("/api/trips/$id") { cookie(organizer) }.andExpect { status { isNoContent() } }
        mockMvc.get("/api/trips/$id") { cookie(organizer) }.andExpect { status { isNotFound() } }
        mockMvc.get("/api/trips/$id") { cookie(friend) }.andExpect { status { isNotFound() } }
        mockMvc.get("/api/trips") { cookie(friend) }.andExpect { jsonPath("$.length()") { value(0) } }
        assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM stored_files WHERE file_key = ?", Int::class.java, key))
        // 이미 없는 여행을 또 지우면 404
        mockMvc.delete("/api/trips/$id") { cookie(organizer) }.andExpect { status { isNotFound() } }
    }

    @Test
    fun `멤버는 여행에서 나갈 수 있고, 총무나 지출에 얽힌 멤버는 나갈 수 없다`() {
        val (organizerId, organizer) = loginUser("은혜")
        val (_, leaver) = loginUser("나갈 친구")
        val (payerId, payer) = loginUser("돈 낸 친구")
        val trip = createTrip(organizer)
        val id = (trip["id"] as Number).toLong()
        join(leaver, trip)
        join(payer, trip)

        // 돈 낸 친구가 낸 지출 (총무와 나눔)
        mockMvc.post("/api/trips/$id/expenses") {
            cookie(payer)
            contentType = MediaType.APPLICATION_JSON
            content = """{"title":"택시","amount":100,"currency":"HKD","rateToBase":1,"payerId":$payerId,"participantIds":[$payerId,$organizerId]}"""
        }.andExpect { status { isCreated() } }

        mockMvc.delete("/api/trips/$id/members/me") { cookie(organizer) }.andExpect { status { isBadRequest() } }
        mockMvc.delete("/api/trips/$id/members/me") { cookie(payer) }.andExpect { status { isConflict() } }

        mockMvc.delete("/api/trips/$id/members/me") { cookie(leaver) }.andExpect { status { isNoContent() } }
        mockMvc.get("/api/trips") { cookie(leaver) }.andExpect { jsonPath("$.length()") { value(0) } }
        mockMvc.get("/api/trips/$id") { cookie(leaver) }.andExpect { status { isNotFound() } }
        mockMvc.get("/api/trips/$id") { cookie(organizer) }.andExpect {
            status { isOk() }
            jsonPath("$.members.length()") { value(2) }
        }
        // 초대 링크로 다시 들어올 수 있다
        join(leaver, trip)
    }

    @Test
    fun `총무는 목적지를 바꿀 수 있고, 이름을 지우면 좌표·나라도 지워진다`() {
        val organizer = loginAs("은혜")
        val trip = createTrip(organizer)
        val (_, member) = loginUser("친구")
        join(member, trip)

        mockMvc.put("/api/trips/${trip["id"]}/destination") {
            cookie(organizer); contentType = MediaType.APPLICATION_JSON
            content = """{"city":"오사카","lat":34.69,"lng":135.5,"countryCode":"jp"}"""
        }.andExpect {
            status { isOk() }
            jsonPath("$.city") { value("오사카") }
            jsonPath("$.countryCode") { value("JP") }
            jsonPath("$.localCurrency") { value("JPY") }
        }
        mockMvc.put("/api/trips/${trip["id"]}/destination") {
            cookie(member); contentType = MediaType.APPLICATION_JSON
            content = """{"city":"도쿄"}"""
        }.andExpect { status { isForbidden() } }
        mockMvc.put("/api/trips/${trip["id"]}/destination") {
            cookie(organizer); contentType = MediaType.APPLICATION_JSON
            content = """{"city":"  "}"""
        }.andExpect {
            status { isOk() }
            jsonPath("$.city") { value(null) }
            jsonPath("$.lat") { value(null) }
            jsonPath("$.countryCode") { value(null) }
        }
    }
}
