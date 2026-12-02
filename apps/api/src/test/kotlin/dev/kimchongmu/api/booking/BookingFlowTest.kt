package dev.kimchongmu.api.booking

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
import org.springframework.test.web.servlet.MvcResult
import org.springframework.test.web.servlet.delete
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import org.springframework.test.web.servlet.put
import org.testcontainers.containers.PostgreSQLContainer
import org.testcontainers.junit.jupiter.Container
import org.testcontainers.junit.jupiter.Testcontainers
import java.util.UUID
import kotlin.test.assertEquals
import kotlin.test.fail

/** 예약·할 일 흐름을 진짜 DB로 검증한다. */
@SpringBootTest(properties = ["app.realtime.heartbeat=300ms"])
@AutoConfigureMockMvc
@Testcontainers
class BookingFlowTest(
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

    private data class Login(val id: Long, val cookie: Cookie)

    private fun loginAs(nickname: String): Login {
        val user = users.upsertByKakaoId("k-${UUID.randomUUID()}", nickname, null)
        return Login(user.id, Cookie(SESSION_COOKIE, tokens.issue(user.id)))
    }

    private fun readMap(body: String) = json.readValue(body, Map::class.java)

    /** 총무가 여행을 만들고 친구가 초대 링크로 들어온 상태 */
    private fun tripWithFriend(): Triple<Long, Login, Login> {
        val organizer = loginAs("총무")
        val trip = readMap(
            mockMvc.post("/api/trips") {
                cookie(organizer.cookie); contentType = MediaType.APPLICATION_JSON; content = """{"title":"홍콩"}"""
            }.andReturn().response.contentAsString,
        )
        val friend = loginAs("친구")
        mockMvc.post("/api/invites/${trip["inviteCode"]}/join") { cookie(friend.cookie) }
        return Triple((trip["id"] as Number).toLong(), organizer, friend)
    }

    private fun create(tripId: Long, who: Login, body: String): Map<*, *> =
        readMap(
            mockMvc.post("/api/trips/$tripId/bookings") {
                cookie(who.cookie); contentType = MediaType.APPLICATION_JSON; content = body
            }.andExpect { status { isCreated() } }.andReturn().response.contentAsString,
        )

    private fun idOf(map: Map<*, *>) = (map["id"] as Number).toLong()

    @Test
    fun `할 일을 만들고 담당자를 정하면, 담당자에게는 내가 맡은 일로 보인다`() {
        val (tripId, organizer, friend) = tripWithFriend()
        val booking = create(
            tripId, organizer,
            """{"title":"  숙소 예약 ","type":"stay","assigneeId":${friend.id},"dueDate":"2027-01-03","memo":"침사추이 근처"}""",
        )
        assertEquals("숙소 예약", booking["title"]) // 앞뒤 공백 정리
        assertEquals("todo", booking["status"])
        assertEquals(false, booking["assignedToMe"])
        assertEquals(true, booking["createdByMe"])

        mockMvc.get("/api/trips/$tripId/bookings") { cookie(friend.cookie) }.andExpect {
            status { isOk() }
            jsonPath("$[0].assignee.nickname") { value("친구") }
            jsonPath("$[0].assignedToMe") { value(true) }
            jsonPath("$[0].createdByMe") { value(false) }
            jsonPath("$[0].dueDate") { value("2027-01-03") }
        }
    }

    @Test
    fun `목록은 남은 것이 위, 마감일이 가까운 순, 마감일 없는 것은 아래`() {
        val (tripId, organizer, _) = tripWithFriend()
        val done = idOf(create(tripId, organizer, """{"title":"항공권","type":"flight","dueDate":"2026-12-01"}"""))
        create(tripId, organizer, """{"title":"유심","type":"etc"}""")
        create(tripId, organizer, """{"title":"디즈니랜드","type":"ticket","dueDate":"2027-01-05"}""")
        create(tripId, organizer, """{"title":"숙소","type":"stay","dueDate":"2026-12-20"}""")
        mockMvc.put("/api/bookings/$done/status") {
            cookie(organizer.cookie); contentType = MediaType.APPLICATION_JSON; content = """{"status":"booked"}"""
        }.andExpect { jsonPath("$.status") { value("booked") } }

        val titles = (json.readValue(
            mockMvc.get("/api/trips/$tripId/bookings") { cookie(organizer.cookie) }.andReturn().response.contentAsString,
            List::class.java,
        ) as List<Map<*, *>>).map { it["title"] }
        assertEquals(listOf("숙소", "디즈니랜드", "유심", "항공권"), titles)
    }

    @Test
    fun `멤버는 누구나 고치고 완료 표시할 수 있고, 빈 칸으로 보내면 지워진다`() {
        val (tripId, organizer, friend) = tripWithFriend()
        val id = idOf(create(tripId, organizer, """{"title":"숙소","type":"stay","assigneeId":${organizer.id},"dueDate":"2026-12-20"}"""))

        mockMvc.put("/api/bookings/$id") {
            cookie(friend.cookie); contentType = MediaType.APPLICATION_JSON
            content = """{"title":"숙소 (2박)","type":"stay","assigneeId":null,"dueDate":null,"memo":""}"""
        }.andExpect {
            status { isOk() }
            jsonPath("$.title") { value("숙소 (2박)") }
            jsonPath("$.assignee") { value(null as Any?) }
            jsonPath("$.dueDate") { value(null as Any?) }
            jsonPath("$.memo") { value(null as Any?) } // 빈 메모는 저장하지 않는다
        }
        // 같은 요청을 두 번 보내도 결과가 같다
        repeat(2) {
            mockMvc.put("/api/bookings/$id/status") {
                cookie(friend.cookie); contentType = MediaType.APPLICATION_JSON; content = """{"status":"booked"}"""
            }.andExpect { jsonPath("$.status") { value("booked") } }
        }
    }

    @Test
    fun `담당자는 여행 멤버여야 하고, 이름이 비었거나 분류가 이상하면 400`() {
        val (tripId, organizer, _) = tripWithFriend()
        val stranger = loginAs("모르는 사람")
        listOf(
            """{"title":"숙소","type":"stay","assigneeId":${stranger.id}}""",
            """{"title":"  ","type":"stay"}""",
            """{"title":"숙소","type":"casino"}""",
        ).forEach { body ->
            mockMvc.post("/api/trips/$tripId/bookings") {
                cookie(organizer.cookie); contentType = MediaType.APPLICATION_JSON; content = body
            }.andExpect { status { isBadRequest() } }
        }
        mockMvc.put("/api/bookings/1/status") {
            cookie(organizer.cookie); contentType = MediaType.APPLICATION_JSON; content = """{"status":"maybe"}"""
        }.andExpect { status { isBadRequest() } }
    }

    @Test
    fun `여행 멤버가 아니면 보거나 고칠 수 없다 (404)`() {
        val (tripId, organizer, _) = tripWithFriend()
        val id = idOf(create(tripId, organizer, """{"title":"숙소","type":"stay"}"""))
        val stranger = loginAs("모르는 사람")

        mockMvc.get("/api/trips/$tripId/bookings") { cookie(stranger.cookie) }.andExpect { status { isNotFound() } }
        mockMvc.put("/api/bookings/$id/status") {
            cookie(stranger.cookie); contentType = MediaType.APPLICATION_JSON; content = """{"status":"booked"}"""
        }.andExpect { status { isNotFound() } }
        mockMvc.delete("/api/bookings/$id") { cookie(stranger.cookie) }.andExpect { status { isNotFound() } }
        mockMvc.get("/api/trips/$tripId/bookings").andExpect { status { isUnauthorized() } }
    }

    @Test
    fun `지우기는 만든 사람이나 총무만 할 수 있다`() {
        val (tripId, organizer, friend) = tripWithFriend()
        val byOrganizer = idOf(create(tripId, organizer, """{"title":"숙소","type":"stay"}"""))
        mockMvc.delete("/api/bookings/$byOrganizer") { cookie(friend.cookie) }.andExpect { status { isForbidden() } }

        val byFriend = idOf(create(tripId, friend, """{"title":"유심","type":"etc"}"""))
        mockMvc.delete("/api/bookings/$byFriend") { cookie(organizer.cookie) }.andExpect { status { isNoContent() } }
        mockMvc.delete("/api/bookings/$byOrganizer") { cookie(organizer.cookie) }.andExpect { status { isNoContent() } }
        mockMvc.get("/api/trips/$tripId/bookings") { cookie(friend.cookie) }.andExpect { jsonPath("$.length()") { value(0) } }
    }

    @Test
    fun `만들기·완료·지우기가 구독 중인 멤버에게 booking 이벤트로 온다`() {
        val (tripId, organizer, friend) = tripWithFriend()
        val stream = subscribe(tripId, friend)

        val id = idOf(create(tripId, organizer, """{"title":"숙소","type":"stay"}"""))
        mockMvc.put("/api/bookings/$id/status") {
            cookie(organizer.cookie); contentType = MediaType.APPLICATION_JSON; content = """{"status":"booked"}"""
        }
        // 이미 완료된 것을 또 완료하면 바뀐 게 없으니 이벤트도 없다
        mockMvc.put("/api/bookings/$id/status") {
            cookie(organizer.cookie); contentType = MediaType.APPLICATION_JSON; content = """{"status":"booked"}"""
        }
        mockMvc.delete("/api/bookings/$id") { cookie(organizer.cookie) }

        eventually { eventNames(stream).size == 3 }
        assertEquals(listOf("booking.created", "booking.updated", "booking.deleted"), eventNames(stream))
    }

    private fun subscribe(tripId: Long, who: Login): MvcResult =
        mockMvc.get("/api/trips/$tripId/events") { cookie(who.cookie); accept = MediaType.TEXT_EVENT_STREAM }
            .andExpect { request { asyncStarted() } }.andReturn()

    private fun eventNames(result: MvcResult): List<String> =
        result.response.contentAsString.lines().filter { it.startsWith("event:") }.map { it.removePrefix("event:") }

    private fun eventually(timeoutMs: Long = 3_000, check: () -> Boolean) {
        val until = System.currentTimeMillis() + timeoutMs
        while (System.currentTimeMillis() < until) {
            if (check()) return
            Thread.sleep(20)
        }
        fail("${timeoutMs}ms 안에 조건이 맞지 않았다")
    }
}
