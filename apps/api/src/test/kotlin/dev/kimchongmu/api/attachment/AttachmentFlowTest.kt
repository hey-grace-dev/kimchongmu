package dev.kimchongmu.api.attachment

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
import kotlin.test.assertNull

/** 바우처 올리기·보기·지우기를 진짜 DB로 검증한다. */
@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class AttachmentFlowTest(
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

        /** 진짜 PNG처럼 시작하는 작은 파일 (앞 8바이트가 PNG 매직 넘버) */
        val PNG = byteArrayOf(0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A) + ByteArray(100) { it.toByte() }
        val PDF = "%PDF-1.7\n바우처".toByteArray()
    }

    private fun loginAs(nickname: String): Cookie {
        val user = users.upsertByKakaoId("k-${UUID.randomUUID()}", nickname, null)
        return Cookie(SESSION_COOKIE, tokens.issue(user.id))
    }

    private fun readMap(body: String) = json.readValue(body, Map::class.java)

    /** 총무가 여행과 할 일을 만들고 친구가 들어온 상태. (할 일 id, 총무, 친구) */
    private fun bookingWithFriend(): Triple<Long, Cookie, Cookie> {
        val organizer = loginAs("총무")
        val trip = readMap(
            mockMvc.post("/api/trips") {
                cookie(organizer); contentType = MediaType.APPLICATION_JSON; content = """{"title":"여행"}"""
            }.andReturn().response.contentAsString,
        )
        val friend = loginAs("친구")
        mockMvc.post("/api/invites/${trip["inviteCode"]}/join") { cookie(friend) }
        val booking = readMap(
            mockMvc.post("/api/trips/${trip["id"]}/bookings") {
                cookie(organizer); contentType = MediaType.APPLICATION_JSON; content = """{"title":"숙소","type":"stay"}"""
            }.andReturn().response.contentAsString,
        )
        return Triple((booking["id"] as Number).toLong(), organizer, friend)
    }

    private fun upload(bookingId: Long, who: Cookie, bytes: ByteArray, name: String = "확인서.png", type: String = "image/png") =
        mockMvc.multipart("/api/bookings/$bookingId/attachments") {
            file(MockMultipartFile("file", name, type, bytes))
            cookie(who)
        }

    @Test
    fun `멤버가 올린 바우처를 다른 멤버가 열어 볼 수 있고, 예약 목록에도 붙는다`() {
        val (bookingId, organizer, friend) = bookingWithFriend()
        val res = upload(bookingId, friend, PNG).andExpect {
            status { isCreated() }
            jsonPath("$.mime") { value("image/png") }
            jsonPath("$.fileName") { value("확인서.png") }
            jsonPath("$.uploadedBy") { value("친구") }
        }.andReturn().response.contentAsString
        val id = (readMap(res)["id"] as Number).toLong()

        val download = mockMvc.get("/api/attachments/$id") { cookie(organizer) }.andExpect {
            status { isOk() }
            header { string("Content-Type", "image/png") }
            header { string("X-Content-Type-Options", "nosniff") }
            header { string("Content-Security-Policy", "sandbox") }
        }.andReturn().response
        assertContentEquals(PNG, download.contentAsByteArray)

        val tripId = jdbc.queryForObject("SELECT trip_id FROM bookings WHERE id = ?", Long::class.java, bookingId)
        mockMvc.get("/api/trips/$tripId/bookings") { cookie(organizer) }.andExpect {
            jsonPath("$[0].attachments.length()") { value(1) }
            jsonPath("$[0].attachments[0].url") { value("/api/attachments/$id") }
            jsonPath("$[0].attachments[0].uploadedByMe") { value(false) }
        }
    }

    @Test
    fun `파일 종류는 이름이 아니라 내용으로 판단한다 (HTML을 사진이라고 올려도 거절)`() {
        val (bookingId, organizer, _) = bookingWithFriend()
        upload(bookingId, organizer, "<script>alert(1)</script>".toByteArray(), "사진.png", "image/png")
            .andExpect { status { isBadRequest() } }
        // PDF는 이름·Content-Type이 엉뚱해도 내용으로 알아본다
        upload(bookingId, organizer, PDF, "voucher", "application/octet-stream").andExpect {
            status { isCreated() }
            jsonPath("$.mime") { value("application/pdf") }
        }
    }

    @Test
    fun `5MB를 넘거나 한 항목에 10개를 넘으면 거절한다`() {
        val (bookingId, organizer, _) = bookingWithFriend()
        val big = PNG + ByteArray(MAX_FILE_BYTES)
        upload(bookingId, organizer, big).andExpect { status { isBadRequest() } }

        repeat(MAX_FILES_PER_BOOKING) { upload(bookingId, organizer, PNG).andExpect { status { isCreated() } } }
        upload(bookingId, organizer, PNG).andExpect { status { isConflict() } }
    }

    @Test
    fun `여행 멤버가 아니면 올리거나 볼 수 없다 (404)`() {
        val (bookingId, organizer, _) = bookingWithFriend()
        val id = (readMap(upload(bookingId, organizer, PNG).andReturn().response.contentAsString)["id"] as Number).toLong()
        val stranger = loginAs("모르는 사람")

        upload(bookingId, stranger, PNG).andExpect { status { isNotFound() } }
        mockMvc.get("/api/attachments/$id") { cookie(stranger) }.andExpect { status { isNotFound() } }
        mockMvc.get("/api/attachments/$id").andExpect { status { isUnauthorized() } }
    }

    @Test
    fun `지우기는 올린 사람이나 총무만, 지우면 파일 내용도 사라진다`() {
        val (bookingId, organizer, friend) = bookingWithFriend()
        val byOrganizer = readMap(upload(bookingId, organizer, PNG).andReturn().response.contentAsString)
        mockMvc.delete("/api/attachments/${byOrganizer["id"]}") { cookie(friend) }.andExpect { status { isForbidden() } }

        val byFriend = readMap(upload(bookingId, friend, PNG).andReturn().response.contentAsString)
        mockMvc.delete("/api/attachments/${byFriend["id"]}") { cookie(organizer) }.andExpect { status { isNoContent() } }
        assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM attachments WHERE booking_id = ?", Int::class.java, bookingId))
    }

    @Test
    fun `예약을 지우면 바우처 파일 내용도 함께 지운다`() {
        val (bookingId, organizer, _) = bookingWithFriend()
        upload(bookingId, organizer, PNG)
        val key = jdbc.queryForObject("SELECT file_key FROM attachments WHERE booking_id = ?", String::class.java, bookingId)

        mockMvc.delete("/api/bookings/$bookingId") { cookie(organizer) }.andExpect { status { isNoContent() } }
        assertNull(jdbc.query("SELECT 1 FROM stored_files WHERE file_key = ?", { rs, _ -> rs.getInt(1) }, key).firstOrNull())
    }
}
