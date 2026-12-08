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
import org.springframework.mock.web.MockMultipartFile
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.delete
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.multipart
import org.springframework.test.web.servlet.post
import org.testcontainers.containers.PostgreSQLContainer
import org.testcontainers.junit.jupiter.Container
import org.testcontainers.junit.jupiter.Testcontainers
import java.util.UUID
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertNotNull

/** 여행 표지 사진과 지난 여행 기록을 진짜 DB로 검증한다. */
@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class TripCoverFlowTest(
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

        val JPG = byteArrayOf(0xFF.toByte(), 0xD8.toByte(), 0xFF.toByte(), 0xE0.toByte()) + ByteArray(200) { it.toByte() }
        val PDF = "%PDF-1.7\n표지".toByteArray()
    }

    private fun loginAs(nickname: String): Cookie {
        val user = users.upsertByKakaoId("k-${UUID.randomUUID()}", nickname, null)
        return Cookie(SESSION_COOKIE, tokens.issue(user.id))
    }

    private fun readMap(body: String) = json.readValue(body, Map::class.java)

    /** 총무가 여행을 만들고 친구가 들어온 상태. (여행 id, 총무, 친구) */
    private fun tripWithFriend(body: String = """{"title":"여행"}"""): Triple<Long, Cookie, Cookie> {
        val organizer = loginAs("총무")
        val trip = readMap(
            mockMvc.post("/api/trips") {
                cookie(organizer); contentType = MediaType.APPLICATION_JSON; content = body
            }.andReturn().response.contentAsString,
        )
        val friend = loginAs("친구")
        mockMvc.post("/api/invites/${trip["inviteCode"]}/join") { cookie(friend) }
        return Triple((trip["id"] as Number).toLong(), organizer, friend)
    }

    private fun upload(tripId: Long, who: Cookie, bytes: ByteArray, type: String = "image/jpeg") =
        mockMvc.multipart("/api/trips/$tripId/cover") {
            file(MockMultipartFile("file", "cover.jpg", type, bytes))
            cookie(who)
        }

    @Test
    fun `총무가 표지 사진을 올리면 멤버 모두 보고, 바꾸면 예전 파일은 지워지고, 지우면 기본으로`() {
        val (tripId, organizer, friend) = tripWithFriend()
        mockMvc.get("/api/trips/$tripId") { cookie(friend) }.andExpect { jsonPath("$.coverUrl") { doesNotExist() } }

        val first = readMap(upload(tripId, organizer, JPG).andExpect { status { isOk() } }.andReturn().response.contentAsString)
        val url = first["coverUrl"] as String?
        assertNotNull(url)
        val oldKey = jdbc.queryForObject("SELECT cover_key FROM trips WHERE id = ?", String::class.java, tripId)

        // 친구 목록에도 같은 주소, 사진도 열린다
        mockMvc.get("/api/trips") { cookie(friend) }.andExpect { jsonPath("$[0].coverUrl") { value(url) } }
        val image = mockMvc.get(url) { cookie(friend) }.andExpect {
            status { isOk() }
            header { string("Content-Type", "image/jpeg") }
        }.andReturn().response
        assertContentEquals(JPG, image.contentAsByteArray)

        // 바꾸면 주소가 바뀌고 예전 파일은 사라진다
        val second = readMap(upload(tripId, organizer, JPG + byteArrayOf(1)).andReturn().response.contentAsString)
        assert(second["coverUrl"] != url)
        assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM stored_files WHERE file_key = ?", Int::class.java, oldKey))

        mockMvc.delete("/api/trips/$tripId/cover") { cookie(organizer) }.andExpect { status { isNoContent() } }
        mockMvc.get("/api/trips/$tripId") { cookie(friend) }.andExpect { jsonPath("$.coverUrl") { doesNotExist() } }
        mockMvc.get("/api/trips/$tripId/cover") { cookie(friend) }.andExpect { status { isNotFound() } }
    }

    @Test
    fun `멤버는 표지를 못 바꾸고, 사진이 아니면 거절, 멤버가 아니면 못 본다`() {
        val (tripId, organizer, friend) = tripWithFriend()
        upload(tripId, friend, JPG).andExpect { status { isForbidden() } }
        upload(tripId, organizer, PDF, "image/jpeg").andExpect { status { isBadRequest() } }
        upload(tripId, organizer, JPG).andExpect { status { isOk() } }
        mockMvc.get("/api/trips/$tripId/cover") { cookie(loginAs("모르는 사람")) }.andExpect { status { isNotFound() } }
    }

    @Test
    fun `여행을 지우면 표지 사진 파일도 지운다`() {
        val (tripId, organizer) = tripWithFriend()
        upload(tripId, organizer, JPG)
        val key = jdbc.queryForObject("SELECT cover_key FROM trips WHERE id = ?", String::class.java, tripId)
        mockMvc.delete("/api/trips/$tripId") { cookie(organizer) }.andExpect { status { isNoContent() } }
        assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM stored_files WHERE file_key = ?", Int::class.java, key))
    }

    @Test
    fun `지난 여행 기록 - 여행마다 일정을 날짜·순서대로`() {
        val (tripId, organizer, friend) = tripWithFriend("""{"title":"지난 여행","startDate":"2025-05-01","endDate":"2025-05-02"}""")
        val place = readMap(
            mockMvc.post("/api/trips/$tripId/places") {
                cookie(organizer); contentType = MediaType.APPLICATION_JSON; content = """{"name":"라멘집","emoji":"🍜"}"""
            }.andReturn().response.contentAsString,
        )
        mockMvc.post("/api/places/${place["id"]}/confirm") { cookie(organizer) }
        mockMvc.post("/api/trips/$tripId/itinerary") {
            cookie(organizer); contentType = MediaType.APPLICATION_JSON; content = """{"dayDate":"2025-05-01","title":"공항 이동"}"""
        }
        mockMvc.post("/api/trips/$tripId/itinerary") {
            cookie(organizer); contentType = MediaType.APPLICATION_JSON; content = """{"dayDate":"2025-05-02","placeId":${place["id"]}}"""
        }

        mockMvc.get("/api/trips/memories") { cookie(friend) }.andExpect {
            status { isOk() }
            jsonPath("$.length()") { value(1) }
            jsonPath("$[0].tripId") { value(tripId) }
            jsonPath("$[0].stops[0].name") { value("공항 이동") }
            jsonPath("$[0].stops[0].isPlace") { value(false) }
            jsonPath("$[0].stops[1].name") { value("라멘집") }
            jsonPath("$[0].stops[1].emoji") { value("🍜") }
        }
    }
}
