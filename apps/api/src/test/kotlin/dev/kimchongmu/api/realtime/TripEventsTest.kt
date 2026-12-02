package dev.kimchongmu.api.realtime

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
import org.springframework.context.ApplicationEventPublisher
import org.springframework.http.MediaType
import org.springframework.mock.web.MockAsyncContext
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.MvcResult
import org.springframework.test.web.servlet.delete
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import org.springframework.test.web.servlet.put
import org.springframework.transaction.support.TransactionTemplate
import org.testcontainers.containers.PostgreSQLContainer
import org.testcontainers.junit.jupiter.Container
import org.testcontainers.junit.jupiter.Testcontainers
import java.util.UUID
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.fail

/**
 * GET /api/trips/{id}/events 를 진짜 DB와 함께 검증한다.
 * MockMvc로 SSE 요청을 열어 둔 채(비동기 요청) 다른 요청으로 데이터를 바꾸고,
 * 열린 응답 본문에 이벤트가 쌓이는지 본다.
 */
@SpringBootTest(properties = ["app.realtime.heartbeat=300ms"])
@AutoConfigureMockMvc
@Testcontainers
class TripEventsTest(
    @Autowired private val mockMvc: MockMvc,
    @Autowired private val users: UserRepository,
    @Autowired private val tokens: SessionTokens,
    @Autowired private val json: ObjectMapper,
    @Autowired private val hub: TripSseHub,
    @Autowired private val springEvents: ApplicationEventPublisher,
    @Autowired private val tx: TransactionTemplate,
) {
    companion object {
        @Container
        @ServiceConnection
        @JvmStatic
        val postgres = PostgreSQLContainer("postgres:16-alpine")
    }

    private fun loginAs(nickname: String): Cookie {
        val user = users.upsertByKakaoId("k-${UUID.randomUUID()}", nickname, null)
        return Cookie(SESSION_COOKIE, tokens.issue(user.id))
    }

    private fun readMap(body: String) = json.readValue(body, Map::class.java)

    private fun tripWithFriend(): Triple<Long, Cookie, Cookie> {
        val organizer = loginAs("총무")
        val trip = readMap(
            mockMvc.post("/api/trips") {
                cookie(organizer); contentType = MediaType.APPLICATION_JSON; content = """{"title":"홍콩"}"""
            }.andReturn().response.contentAsString,
        )
        val friend = loginAs("친구")
        mockMvc.post("/api/invites/${trip["inviteCode"]}/join") { cookie(friend) }
        return Triple((trip["id"] as Number).toLong(), organizer, friend)
    }

    private fun addPlace(tripId: Long, who: Cookie): Long {
        val res = mockMvc.post("/api/trips/$tripId/places") {
            cookie(who); contentType = MediaType.APPLICATION_JSON; content = """{"name":"침사추이 딤섬집"}"""
        }.andExpect { status { isCreated() } }.andReturn().response.contentAsString
        return (readMap(res)["id"] as Number).toLong()
    }

    /** SSE 구독을 연다. 응답은 끝나지 않고 열려 있다(asyncStarted). */
    private fun subscribe(tripId: Long, who: Cookie): MvcResult =
        mockMvc.get("/api/trips/$tripId/events") {
            cookie(who); accept = MediaType.TEXT_EVENT_STREAM
        }.andExpect {
            status { isOk() }
            request { asyncStarted() }
            header { string("Content-Type", org.hamcrest.Matchers.startsWith(MediaType.TEXT_EVENT_STREAM_VALUE)) }
            // 앞단 프록시가 gzip으로 압축하면서 이벤트를 붙잡지 않도록 (브라우저에 실시간으로 안 오는 문제)
            header { string("Cache-Control", org.hamcrest.Matchers.containsString("no-transform")) }
            header { string("X-Accel-Buffering", "no") }
        }.andReturn()

    /** 지금까지 받은 이벤트들 (이름, data). heartbeat 같은 주석 줄은 뺀다. */
    private fun eventsOf(result: MvcResult): List<Pair<String, Map<*, *>>> =
        result.response.contentAsString.split("\n\n").mapNotNull { block ->
            val lines = block.lines()
            val name = lines.firstOrNull { it.startsWith("event:") }?.removePrefix("event:") ?: return@mapNotNull null
            val data = lines.first { it.startsWith("data:") }.removePrefix("data:")
            name to readMap(data)
        }

    /** 이벤트는 다른 요청의 커밋 뒤에 오므로, 조건이 맞을 때까지 잠깐 기다린다 */
    private fun eventually(timeoutMs: Long = 3_000, check: () -> Boolean) {
        val until = System.currentTimeMillis() + timeoutMs
        while (System.currentTimeMillis() < until) {
            if (check()) return
            Thread.sleep(20)
        }
        fail("${timeoutMs}ms 안에 조건이 맞지 않았다")
    }

    @Test
    fun `여행 멤버가 아니면 구독할 수 없다 (404, 다른 API와 같은 규칙)`() {
        val (tripId, _, _) = tripWithFriend()
        val stranger = loginAs("모르는 사람")

        mockMvc.get("/api/trips/$tripId/events") {
            cookie(stranger); accept = MediaType.TEXT_EVENT_STREAM
        }.andExpect {
            status { isNotFound() }
            request { asyncNotStarted() }
        }
        // 없는 여행도 똑같이 404 → 응답만으로는 여행이 있는지 알 수 없다
        mockMvc.get("/api/trips/999999/events") { cookie(stranger); accept = MediaType.TEXT_EVENT_STREAM }
            .andExpect { status { isNotFound() } }
        // 로그인 안 하면 401
        mockMvc.get("/api/trips/$tripId/events") { accept = MediaType.TEXT_EVENT_STREAM }
            .andExpect { status { isUnauthorized() } }

        assertEquals(0, hub.subscriberCount(tripId))
    }

    @Test
    fun `친구가 투표하면 구독 중인 멤버에게 place_updated가 온다`() {
        val (tripId, organizer, friend) = tripWithFriend()
        val placeId = addPlace(tripId, organizer)
        val organizerStream = subscribe(tripId, organizer)

        mockMvc.put("/api/places/$placeId/vote") { cookie(friend) }.andExpect { status { isOk() } }

        eventually { eventsOf(organizerStream).isNotEmpty() }
        val (name, data) = eventsOf(organizerStream).single()
        assertEquals("place.updated", name)
        assertEquals(placeId, (data["placeId"] as Number).toLong())
    }

    @Test
    fun `추가·확정·되돌리기·삭제가 순서대로 오고, 다른 여행 구독자에게는 가지 않는다`() {
        val (tripId, organizer, friend) = tripWithFriend()
        val (otherTripId, otherOrganizer, _) = tripWithFriend()
        val friendStream = subscribe(tripId, friend)
        val otherStream = subscribe(otherTripId, otherOrganizer)

        val placeId = addPlace(tripId, organizer)
        mockMvc.post("/api/places/$placeId/confirm") { cookie(organizer) }.andExpect { status { isOk() } }
        mockMvc.post("/api/places/$placeId/reopen") { cookie(organizer) }.andExpect { status { isOk() } }
        mockMvc.delete("/api/places/$placeId") { cookie(organizer) }.andExpect { status { isNoContent() } }

        eventually { eventsOf(friendStream).size == 4 }
        assertEquals(
            listOf("place.created", "place.updated", "place.updated", "place.deleted"),
            eventsOf(friendStream).map { it.first },
        )
        assertEquals(emptyList(), eventsOf(otherStream))
    }

    @Test
    fun `일정 추가·옮기기·확정 해제가 itinerary 이벤트로 온다`() {
        val organizer = loginAs("총무")
        val trip = readMap(
            mockMvc.post("/api/trips") {
                cookie(organizer); contentType = MediaType.APPLICATION_JSON
                content = """{"title":"홍콩","startDate":"2027-01-10","endDate":"2027-01-12"}"""
            }.andReturn().response.contentAsString,
        )
        val tripId = (trip["id"] as Number).toLong()
        val placeId = addPlace(tripId, organizer)
        mockMvc.post("/api/places/$placeId/confirm") { cookie(organizer) }
        val stream = subscribe(tripId, organizer)

        val item = readMap(
            mockMvc.post("/api/trips/$tripId/itinerary") {
                cookie(organizer); contentType = MediaType.APPLICATION_JSON; content = """{"placeId":$placeId,"dayDate":"2027-01-10"}"""
            }.andReturn().response.contentAsString,
        )
        val itemId = (item["id"] as Number).toLong()
        mockMvc.put("/api/itinerary/$itemId/position") {
            cookie(organizer); contentType = MediaType.APPLICATION_JSON; content = """{"version":0,"dayDate":"2027-01-11"}"""
        }
        mockMvc.post("/api/places/$placeId/reopen") { cookie(organizer) } // 확정 해제 → 일정에서도 빠짐

        eventually { eventsOf(stream).size == 4 }
        assertEquals(
            listOf("itinerary.created", "itinerary.updated", "place.updated", "itinerary.deleted"),
            eventsOf(stream).map { it.first },
        )
        assertEquals(itemId, (eventsOf(stream).last().second["itemId"] as Number).toLong())
    }

    @Test
    fun `실패한 요청이나 롤백된 트랜잭션은 이벤트를 보내지 않는다`() {
        val (tripId, organizer, friend) = tripWithFriend()
        val placeId = addPlace(tripId, organizer)
        val stream = subscribe(tripId, organizer)

        // 총무가 아니라 403 → 아무것도 안 바뀌었으니 알릴 것도 없다
        mockMvc.post("/api/places/$placeId/confirm") { cookie(friend) }.andExpect { status { isForbidden() } }
        // 트랜잭션 안에서 이벤트를 냈지만 롤백 → 커밋 뒤에만 보내므로 나가지 않는다
        tx.executeWithoutResult { status ->
            springEvents.publishEvent(TripEvent.place(TripEvent.PLACE_UPDATED, tripId, placeId))
            status.setRollbackOnly()
        }
        // 비교용: 그다음 커밋된 변경은 온다 → 위 두 개가 "늦게 오는" 게 아니라 "안 온다"는 것을 확인
        mockMvc.put("/api/places/$placeId/vote") { cookie(friend) }

        eventually { eventsOf(stream).isNotEmpty() }
        Thread.sleep(100)
        assertEquals(listOf("place.updated"), eventsOf(stream).map { it.first })
    }

    @Test
    fun `조용할 때는 heartbeat 주석이 오고, 연결이 끝나면 구독자 목록에서 빠진다`() {
        val (tripId, organizer, friend) = tripWithFriend()
        val first = subscribe(tripId, organizer)
        subscribe(tripId, friend)
        assertEquals(2, hub.subscriberCount(tripId))

        // 이 테스트는 heartbeat를 300ms로 줄여 두었다
        eventually { first.response.contentAsString.contains(":ping") }
        assertFalse(eventsOf(first).any(), "heartbeat는 이벤트가 아니라 주석이라 화면이 새로고침하지 않는다")

        // 연결이 끝나면(브라우저 탭 닫힘, 시간 초과 등) 정리된다
        (first.request.asyncContext as MockAsyncContext).complete()
        eventually { hub.subscriberCount(tripId) == 1 }
    }
}
