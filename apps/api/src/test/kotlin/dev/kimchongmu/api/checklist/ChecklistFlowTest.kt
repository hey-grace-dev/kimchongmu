package dev.kimchongmu.api.checklist

import com.fasterxml.jackson.databind.ObjectMapper
import dev.kimchongmu.api.auth.SESSION_COOKIE
import dev.kimchongmu.api.auth.SessionTokens
import dev.kimchongmu.api.realtime.TripEvent
import dev.kimchongmu.api.realtime.TripEventPublisher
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
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.delete
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import org.springframework.test.web.servlet.put
import org.testcontainers.containers.PostgreSQLContainer
import org.testcontainers.junit.jupiter.Container
import org.testcontainers.junit.jupiter.Testcontainers
import java.util.UUID
import java.util.concurrent.ConcurrentLinkedQueue
import kotlin.test.assertEquals

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class ChecklistFlowTest(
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

        /** 커밋 뒤 실시간으로 나간 이벤트 */
        val published = ConcurrentLinkedQueue<TripEvent>()
    }

    @TestConfiguration
    class RecordEvents {
        @Bean
        @Primary
        fun recordingPublisher() = object : TripEventPublisher {
            override fun publish(event: TripEvent) {
                published.add(event)
            }
        }
    }

    private data class Login(val id: Long, val cookie: Cookie)

    private fun loginAs(nickname: String): Login {
        val user = users.upsertByKakaoId("k-${UUID.randomUUID()}", nickname, null)
        return Login(user.id, Cookie(SESSION_COOKIE, tokens.issue(user.id)))
    }

    private fun tripWithFriend(): Triple<Long, Login, Login> {
        val organizer = loginAs("총무")
        val trip = json.readValue(
            mockMvc.post("/api/trips") { cookie(organizer.cookie); contentType = MediaType.APPLICATION_JSON; content = """{"title":"제주"}""" }
                .andReturn().response.contentAsString,
            Map::class.java,
        )
        val friend = loginAs("친구")
        mockMvc.post("/api/invites/${trip["inviteCode"]}/join") { cookie(friend.cookie) }
        return Triple((trip["id"] as Number).toLong(), organizer, friend)
    }

    private fun add(tripId: Long, who: Login, title: String, personal: Boolean): Long =
        (json.readValue(
            mockMvc.post("/api/trips/$tripId/checklist") {
                cookie(who.cookie); contentType = MediaType.APPLICATION_JSON
                content = """{"title":"$title","personal":$personal}"""
            }.andExpect { status { isCreated() } }.andReturn().response.contentAsString,
            Map::class.java,
        )["id"] as Number).toLong()

    private fun titles(tripId: Long, who: Login): List<String> =
        json.readValue(
            mockMvc.get("/api/trips/$tripId/checklist") { cookie(who.cookie) }.andReturn().response.contentAsString,
            List::class.java,
        ).map { (it as Map<*, *>)["title"] as String }

    private fun checklistEvents(tripId: Long) = published.count { it.tripId == tripId && it.type == TripEvent.CHECKLIST_UPDATED }

    @Test
    fun `공용은 모두가 보고 체크하며 누가 챙겼는지 남고, 개인 준비물은 본인만 본다`() {
        val (tripId, organizer, friend) = tripWithFriend()
        val adapter = add(tripId, organizer, "멀티 어댑터", personal = false)
        val passport = add(tripId, friend, "여권", personal = true)

        assertEquals(listOf("멀티 어댑터"), titles(tripId, organizer)) // 친구의 개인 준비물은 안 보임
        assertEquals(listOf("멀티 어댑터", "여권"), titles(tripId, friend))

        mockMvc.put("/api/checklist/$adapter/done") {
            cookie(friend.cookie); contentType = MediaType.APPLICATION_JSON; content = """{"done":true}"""
        }.andExpect {
            jsonPath("$.done") { value(true) }
            jsonPath("$.doneBy") { value("친구") }
        }

        // 남의 개인 준비물은 체크·삭제할 수 없다 (없는 것처럼 404)
        mockMvc.put("/api/checklist/$passport/done") {
            cookie(organizer.cookie); contentType = MediaType.APPLICATION_JSON; content = """{"done":true}"""
        }.andExpect { status { isNotFound() } }
        mockMvc.delete("/api/checklist/$passport") { cookie(organizer.cookie) }.andExpect { status { isNotFound() } }

        // 여행 멤버가 아니면 목록도 404
        mockMvc.get("/api/trips/$tripId/checklist") { cookie(loginAs("남").cookie) }.andExpect { status { isNotFound() } }
    }

    @Test
    fun `공용 지우기는 만든 사람이나 총무만, 바뀌면 공용만 실시간으로 알린다`() {
        val (tripId, organizer, friend) = tripWithFriend()
        val mine = add(tripId, friend, "우산", personal = false)
        val byOrganizer = add(tripId, organizer, "상비약", personal = false)
        add(tripId, friend, "잠옷", personal = true)
        assertEquals(2, checklistEvents(tripId)) // 개인 준비물 추가는 알리지 않음

        mockMvc.delete("/api/checklist/$byOrganizer") { cookie(friend.cookie) }.andExpect { status { isForbidden() } }
        mockMvc.delete("/api/checklist/$mine") { cookie(organizer.cookie) }.andExpect { status { isNoContent() } } // 총무는 지울 수 있다
        mockMvc.delete("/api/checklist/$byOrganizer") { cookie(organizer.cookie) }.andExpect { status { isNoContent() } }
        assertEquals(4, checklistEvents(tripId))
    }

    @Test
    fun `추천 준비물은 두 번 눌러도 한 벌만 들어간다`() {
        val (tripId, organizer, _) = tripWithFriend()
        repeat(2) {
            mockMvc.post("/api/trips/$tripId/checklist/suggested") {
                cookie(organizer.cookie); contentType = MediaType.APPLICATION_JSON; content = """{"personal":true}"""
            }.andExpect { status { isOk() } }
        }
        assertEquals(ChecklistService.SUGGESTED_PERSONAL, titles(tripId, organizer))

        mockMvc.post("/api/trips/$tripId/checklist") {
            cookie(organizer.cookie); contentType = MediaType.APPLICATION_JSON; content = """{"title":"   "}"""
        }.andExpect { status { isBadRequest() } }
    }
}
