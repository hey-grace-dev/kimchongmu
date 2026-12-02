package dev.kimchongmu.api.push

import com.fasterxml.jackson.databind.ObjectMapper
import dev.kimchongmu.api.auth.SESSION_COOKIE
import dev.kimchongmu.api.auth.SessionTokens
import dev.kimchongmu.api.user.UserRepository
import jakarta.servlet.http.Cookie
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.context.TestConfiguration
import org.springframework.boot.testcontainers.service.connection.ServiceConnection
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Primary
import org.springframework.http.MediaType
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.delete
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import org.springframework.test.web.servlet.put
import org.testcontainers.containers.PostgreSQLContainer
import org.testcontainers.junit.jupiter.Container
import org.testcontainers.junit.jupiter.Testcontainers
import java.time.LocalDate
import java.time.ZoneId
import java.util.Base64
import java.util.UUID
import java.util.concurrent.ConcurrentLinkedQueue
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** 웹 푸시 알림: 가짜 푸시 서버로 "누구에게, 언제, 한 번만" 가는지 확인한다 */
@SpringBootTest(properties = ["app.push.vapid-public-key=test-public-key", "app.push.cron-token=test-cron"])
@AutoConfigureMockMvc
@Testcontainers
class PushFlowTest(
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

        /** 가짜 푸시 서버가 받은 알림: (기기 주소, 내용) */
        val received = ConcurrentLinkedQueue<Pair<String, Map<*, *>>>()
        private val mapper = ObjectMapper()

        private fun key(bytes: Int) = Base64.getUrlEncoder().withoutPadding().encodeToString(ByteArray(bytes) { 1 })
        val P256DH = key(65)
        val AUTH = key(16)
    }

    @TestConfiguration
    class FakePushServer {
        @Bean
        @Primary
        fun fakeSender() = object : PushSender {
            override val enabled = true
            override fun send(target: PushTarget, payload: String): PushResult {
                if ("gone" in target.endpoint) return PushResult.GONE
                received.add(target.endpoint to mapper.readValue(payload, Map::class.java))
                return PushResult.SENT
            }
        }
    }

    @BeforeEach
    fun clear() = received.clear()

    private data class Login(val id: Long, val cookie: Cookie)

    private fun loginAs(nickname: String): Login {
        val user = users.upsertByKakaoId("k-${UUID.randomUUID()}", nickname, null)
        return Login(user.id, Cookie(SESSION_COOKIE, tokens.issue(user.id)))
    }

    private fun subscribe(who: Login, endpoint: String) =
        mockMvc.post("/api/push/subscriptions") {
            cookie(who.cookie); contentType = MediaType.APPLICATION_JSON
            content = """{"endpoint":"$endpoint","keys":{"p256dh":"$P256DH","auth":"$AUTH"}}"""
        }

    private fun tripWithFriend(body: String = """{"title":"홍콩"}"""): Triple<Long, Login, Login> {
        val organizer = loginAs("총무")
        val trip = json.readValue(
            mockMvc.post("/api/trips") { cookie(organizer.cookie); contentType = MediaType.APPLICATION_JSON; content = body }
                .andReturn().response.contentAsString,
            Map::class.java,
        )
        val friend = loginAs("친구")
        mockMvc.post("/api/invites/${trip["inviteCode"]}/join") { cookie(friend.cookie) }
        return Triple((trip["id"] as Number).toLong(), organizer, friend)
    }

    private fun createBooking(tripId: Long, who: Login, body: String): Long =
        (json.readValue(
            mockMvc.post("/api/trips/$tripId/bookings") { cookie(who.cookie); contentType = MediaType.APPLICATION_JSON; content = body }
                .andExpect { status { isCreated() } }.andReturn().response.contentAsString,
            Map::class.java,
        )["id"] as Number).toLong()

    /** 알림은 다른 스레드에서 보내므로 잠깐 기다리며 확인한다 */
    private fun eventually(check: () -> Boolean) {
        val until = System.currentTimeMillis() + 3000
        while (System.currentTimeMillis() < until) {
            if (check()) return
            Thread.sleep(20)
        }
        assertTrue(check(), "3초 안에 조건이 맞지 않음")
    }

    @Test
    fun `공식 푸시 서버 주소만 구독할 수 있다 (SSRF 방지)`() {
        val me = loginAs("나")
        mockMvc.get("/api/push/key") { cookie(me.cookie) }.andExpect {
            jsonPath("$.enabled") { value(true) }
            jsonPath("$.publicKey") { value("test-public-key") }
        }
        subscribe(me, "http://fcm.googleapis.com/fcm/send/abc").andExpect { status { isBadRequest() } } // https 아님
        subscribe(me, "https://169.254.169.254/latest").andExpect { status { isBadRequest() } } // 내부 주소
        subscribe(me, "https://fcm.googleapis.com.evil.test/x").andExpect { status { isBadRequest() } } // 비슷한 가짜 주소
        subscribe(me, "https://fcm.googleapis.com:8443/x").andExpect { status { isBadRequest() } }

        val endpoint = "https://fcm.googleapis.com/fcm/send/${UUID.randomUUID()}"
        subscribe(me, endpoint).andExpect { status { isNoContent() } }
        subscribe(me, "https://web.push.apple.com/${UUID.randomUUID()}").andExpect { status { isNoContent() } }
        mockMvc.get("/api/push/subscriptions/status?endpoint=$endpoint") { cookie(me.cookie) }
            .andExpect { jsonPath("$.subscribed") { value(true) } }

        mockMvc.delete("/api/push/subscriptions?endpoint=$endpoint") { cookie(me.cookie) }.andExpect { status { isNoContent() } }
        mockMvc.get("/api/push/subscriptions/status?endpoint=$endpoint") { cookie(me.cookie) }
            .andExpect { jsonPath("$.subscribed") { value(false) } }
        subscribe(loginAs("x"), endpoint.replace("https", "ftp")).andExpect { status { isBadRequest() } }
        mockMvc.post("/api/push/subscriptions") { contentType = MediaType.APPLICATION_JSON; content = "{}" }
            .andExpect { status { isUnauthorized() } }
    }

    @Test
    fun `다른 사람이 할 일을 맡기면 담당자에게만 알림, 스스로 맡거나 그대로면 알리지 않는다`() {
        val (tripId, organizer, friend) = tripWithFriend()
        val friendDevice = "https://fcm.googleapis.com/fcm/send/${UUID.randomUUID()}"
        subscribe(friend, friendDevice).andExpect { status { isNoContent() } }
        subscribe(organizer, "https://fcm.googleapis.com/fcm/send/${UUID.randomUUID()}")

        val bookingId = createBooking(tripId, organizer, """{"title":"호텔 예약","type":"stay","assigneeId":${friend.id}}""")
        eventually { received.any { it.first == friendDevice } }
        val (_, message) = received.single()
        assertEquals("홍콩", message["title"])
        assertEquals("총무님이 '호텔 예약'을(를) 맡겼어요", message["body"])
        assertEquals("/trips/$tripId/bookings", message["url"])

        received.clear()
        // 담당자 그대로 이름만 고침 → 알림 없음, 스스로 맡음 → 알림 없음
        mockMvc.put("/api/bookings/$bookingId") {
            cookie(organizer.cookie); contentType = MediaType.APPLICATION_JSON
            content = """{"title":"호텔 예약(2박)","type":"stay","assigneeId":${friend.id}}"""
        }.andExpect { status { isOk() } }
        createBooking(tripId, friend, """{"title":"유심","type":"etc","assigneeId":${friend.id}}""")
        Thread.sleep(300)
        assertEquals(0, received.size)
    }

    @Test
    fun `구독이 사라진 기기는 보내다가 지운다`() {
        val (tripId, organizer, friend) = tripWithFriend()
        val gone = "https://fcm.googleapis.com/fcm/send/gone-${UUID.randomUUID()}"
        subscribe(friend, gone)
        createBooking(tripId, organizer, """{"title":"항공","type":"flight","assigneeId":${friend.id}}""")
        eventually {
            mockMvc.get("/api/push/subscriptions/status?endpoint=$gone") { cookie(friend.cookie) }
                .andReturn().response.contentAsString.contains("false")
        }
    }

    @Test
    fun `아침 알림은 토큰이 맞을 때만, 마감 할 일과 예약 누락을 하루 한 번 보낸다`() {
        val today = LocalDate.now(ZoneId.of("Asia/Seoul"))
        val (tripId, organizer, friend) = tripWithFriend(
            """{"title":"오사카","startDate":"${today.plusDays(3)}","endDate":"${today.plusDays(5)}"}""",
        )
        val friendDevice = "https://updates.push.services.mozilla.com/wpush/v2/${UUID.randomUUID()}"
        val organizerDevice = "https://fcm.googleapis.com/fcm/send/${UUID.randomUUID()}"
        subscribe(friend, friendDevice)
        subscribe(organizer, organizerDevice)
        createBooking(tripId, organizer, """{"title":"숙소","type":"stay","assigneeId":${friend.id},"dueDate":"$today"}""")
        createBooking(tripId, organizer, """{"title":"환전","type":"etc","assigneeId":${friend.id},"dueDate":"${today.minusDays(1)}"}""")
        createBooking(tripId, organizer, """{"title":"먼 할 일","type":"etc","assigneeId":${friend.id},"dueDate":"${today.plusDays(10)}"}""")
        eventually { received.size >= 3 } // 담당 알림 3건(바로 보내는 것)
        received.clear()

        mockMvc.post("/api/internal/daily-reminders").andExpect { status { isNotFound() } }
        mockMvc.post("/api/internal/daily-reminders") { header("X-Cron-Token", "wrong") }.andExpect { status { isNotFound() } }

        mockMvc.post("/api/internal/daily-reminders") { header("X-Cron-Token", "test-cron") }
            .andExpect { status { isOk() } }
        val toFriend = received.filter { it.first == friendDevice }.map { it.second }
        assertEquals(1, toFriend.size)
        assertEquals("마감 지남 1 · 오늘 마감 1: 환전 외 1개", toFriend[0]["body"])
        val toOrganizer = received.filter { it.first == organizerDevice }.map { it.second }
        assertEquals("출발 D-3인데 아직 안 끝난 예약·할 일이 3개 있어요", toOrganizer.single()["body"])

        received.clear()
        mockMvc.post("/api/internal/daily-reminders") { header("X-Cron-Token", "test-cron") }
        assertEquals(0, received.count { it.first == friendDevice || it.first == organizerDevice }) // 같은 날 두 번째는 안 감
    }
}
