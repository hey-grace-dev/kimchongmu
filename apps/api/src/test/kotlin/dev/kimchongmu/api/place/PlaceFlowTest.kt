package dev.kimchongmu.api.place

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
import org.springframework.test.web.servlet.delete
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import org.springframework.test.web.servlet.put
import org.testcontainers.containers.PostgreSQLContainer
import org.testcontainers.junit.jupiter.Container
import org.testcontainers.junit.jupiter.Testcontainers
import java.util.UUID

/** 후보 등록 → 투표 → 총무 확정 흐름을 진짜 DB로 검증한다. */
@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class PlaceFlowTest(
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

    private fun loginAs(nickname: String): Cookie {
        val user = users.upsertByKakaoId("k-${UUID.randomUUID()}", nickname, null)
        return Cookie(SESSION_COOKIE, tokens.issue(user.id))
    }

    private fun readMap(body: String) = json.readValue(body, Map::class.java)

    /** 총무가 여행을 만들고, 친구가 초대 링크로 들어온 상태를 만든다 */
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

    private fun addPlace(tripId: Long, who: Cookie, body: String = """{"name":"침사추이 딤섬집","category":"food"}"""): Long {
        val res = mockMvc.post("/api/trips/$tripId/places") {
            cookie(who); contentType = MediaType.APPLICATION_JSON; content = body
        }.andExpect { status { isCreated() } }.andReturn().response.contentAsString
        return (readMap(res)["id"] as Number).toLong()
    }

    @Test
    fun `멤버는 후보를 올리고, 투표는 한 사람당 한 번만 센다`() {
        val (tripId, organizer, friend) = tripWithFriend()
        val placeId = addPlace(tripId, friend)

        // 같은 사람이 두 번 눌러도 1표
        repeat(2) { mockMvc.put("/api/places/$placeId/vote") { cookie(friend) } }
        mockMvc.put("/api/places/$placeId/vote") { cookie(organizer) }.andExpect {
            status { isOk() }
            jsonPath("$.voteCount") { value(2) }
            jsonPath("$.votedByMe") { value(true) }
        }

        // 취소하면 1표, 목록에서도 같은 결과
        mockMvc.delete("/api/places/$placeId/vote") { cookie(friend) }.andExpect { jsonPath("$.voteCount") { value(1) } }
        mockMvc.get("/api/trips/$tripId/places") { cookie(friend) }.andExpect {
            status { isOk() }
            jsonPath("$[0].name") { value("침사추이 딤섬집") }
            jsonPath("$[0].addedBy.nickname") { value("친구") }
            jsonPath("$[0].voteCount") { value(1) }
            jsonPath("$[0].votedByMe") { value(false) }
            jsonPath("$[0].voters[0].nickname") { value("총무") }
        }
    }

    @Test
    fun `여행 멤버가 아니면 후보를 보거나 투표할 수 없다 (404)`() {
        val (tripId, _, friend) = tripWithFriend()
        val placeId = addPlace(tripId, friend)
        val stranger = loginAs("모르는 사람")

        mockMvc.get("/api/trips/$tripId/places") { cookie(stranger) }.andExpect { status { isNotFound() } }
        mockMvc.put("/api/places/$placeId/vote") { cookie(stranger) }.andExpect { status { isNotFound() } }
        mockMvc.post("/api/trips/$tripId/places") {
            cookie(stranger); contentType = MediaType.APPLICATION_JSON; content = """{"name":"몰래"}"""
        }.andExpect { status { isNotFound() } }
    }

    @Test
    fun `확정은 총무만 하고, 확정된 장소에는 투표할 수 없다`() {
        val (tripId, organizer, friend) = tripWithFriend()
        val placeId = addPlace(tripId, friend)

        mockMvc.post("/api/places/$placeId/confirm") { cookie(friend) }.andExpect { status { isForbidden() } }
        mockMvc.post("/api/places/$placeId/confirm") { cookie(organizer) }.andExpect {
            status { isOk() }
            jsonPath("$.status") { value("confirmed") }
        }
        mockMvc.put("/api/places/$placeId/vote") { cookie(friend) }.andExpect { status { isConflict() } }

        // 후보로 되돌리면 다시 투표할 수 있다
        mockMvc.post("/api/places/$placeId/reopen") { cookie(organizer) }.andExpect { jsonPath("$.status") { value("candidate") } }
        mockMvc.put("/api/places/$placeId/vote") { cookie(friend) }.andExpect { status { isOk() } }
    }

    @Test
    fun `삭제는 올린 사람이나 총무만 할 수 있다`() {
        val (tripId, organizer, friend) = tripWithFriend()
        val byOrganizer = addPlace(tripId, organizer)
        mockMvc.delete("/api/places/$byOrganizer") { cookie(friend) }.andExpect { status { isForbidden() } }

        val byFriend = addPlace(tripId, friend)
        mockMvc.delete("/api/places/$byFriend") { cookie(friend) }.andExpect { status { isNoContent() } }
        mockMvc.delete("/api/places/$byOrganizer") { cookie(organizer) }.andExpect { status { isNoContent() } }
        mockMvc.get("/api/trips/$tripId/places") { cookie(friend) }.andExpect { jsonPath("$.length()") { value(0) } }
    }

    @Test
    fun `이름이 없거나, 분류가 이상하거나, 지도 링크가 http가 아니면 400`() {
        val (tripId, _, friend) = tripWithFriend()
        listOf(
            """{"name":" "}""",
            """{"name":"카페","category":"casino"}""",
            """{"name":"카페","mapUrl":"javascript:alert(1)"}""",
        ).forEach { body ->
            mockMvc.post("/api/trips/$tripId/places") {
                cookie(friend); contentType = MediaType.APPLICATION_JSON; content = body
            }.andExpect { status { isBadRequest() } }
        }
        // https 지도 링크는 받는다. 현지어 주소(택시 기사에게 보여줄 주소)도 저장된다
        addPlace(
            tripId, friend,
            """{"name":"빅토리아 피크","mapUrl":"https://maps.google.com/?q=victoria+peak","category":"sight","localAddress":"香港山頂道128號"}""",
        )
        mockMvc.get("/api/trips/$tripId/places") { cookie(friend) }.andExpect {
            jsonPath("$[0].localAddress") { value("香港山頂道128號") }
        }
    }

    @Test
    fun `이모지는 올릴 때 고르고, 올린 사람이나 총무만 바꾼다`() {
        val (tripId, organizer, friend) = tripWithFriend()
        val placeId = addPlace(tripId, friend, """{"name":"이치란 라멘","category":"food","emoji":"🍜"}""")
        mockMvc.get("/api/trips/$tripId/places") { cookie(friend) }.andExpect { jsonPath("$[0].emoji") { value("🍜") } }

        val emoji = { who: Cookie, body: String ->
            mockMvc.put("/api/places/$placeId/emoji") { cookie(who); contentType = MediaType.APPLICATION_JSON; content = body }
        }
        emoji(friend, """{"emoji":"🍣"}""").andExpect { status { isOk() }; jsonPath("$.emoji") { value("🍣") } }
        emoji(organizer, """{"emoji":"👨‍👩‍👧"}""").andExpect { status { isOk() }; jsonPath("$.emoji") { value("👨‍👩‍👧") } }
        // 글자가 섞이면 이모지가 아니다
        emoji(friend, """{"emoji":"라멘"}""").andExpect { status { isBadRequest() } }
        // 비우면 분류 기본값으로 (null)
        emoji(friend, """{"emoji":""}""").andExpect { status { isOk() }; jsonPath("$.emoji") { doesNotExist() } }

        // 다른 멤버는 바꿀 수 없다
        val other = loginAs("다른친구")
        val trip = readMap(mockMvc.get("/api/trips/$tripId") { cookie(organizer) }.andReturn().response.contentAsString)
        mockMvc.post("/api/invites/${trip["inviteCode"]}/join") { cookie(other) }
        emoji(other, """{"emoji":"🍙"}""").andExpect { status { isForbidden() } }
    }
}
