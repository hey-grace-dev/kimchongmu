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
import org.springframework.test.web.servlet.multipart
import org.springframework.test.web.servlet.post
import org.testcontainers.containers.PostgreSQLContainer
import org.testcontainers.junit.jupiter.Container
import org.testcontainers.junit.jupiter.Testcontainers
import java.util.UUID

/** 파일 올리기 남용 막기: 데모 사용자 금지, 여행 합계 상한, 전체 합계 상한 (작은 값으로 바꿔서 확인) */
@SpringBootTest(properties = ["app.upload.trip-limit-mb=1", "app.upload.total-limit-mb=3"])
@AutoConfigureMockMvc
@Testcontainers
class UploadGuardTest(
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

        /** PNG 매직 넘버로 시작하는 kb 킬로바이트짜리 파일 */
        fun png(kb: Int) = byteArrayOf(0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A) + ByteArray(kb * 1024)
    }

    private fun login(kakaoId: String = "k-${UUID.randomUUID()}"): Cookie =
        Cookie(SESSION_COOKIE, tokens.issue(users.upsertByKakaoId(kakaoId, "총무", null).id))

    /** 여행과 할 일 하나 (여행 id, 할 일 id) */
    private fun tripWithBooking(who: Cookie): Pair<Long, Long> {
        val trip = json.readTree(
            mockMvc.post("/api/trips") { cookie(who); contentType = MediaType.APPLICATION_JSON; content = """{"title":"여행"}""" }
                .andReturn().response.contentAsString,
        )["id"].asLong()
        val booking = json.readTree(
            mockMvc.post("/api/trips/$trip/bookings") { cookie(who); contentType = MediaType.APPLICATION_JSON; content = """{"title":"숙소","type":"stay"}""" }
                .andReturn().response.contentAsString,
        )["id"].asLong()
        return trip to booking
    }

    private fun upload(bookingId: Long, who: Cookie, bytes: ByteArray) =
        mockMvc.multipart("/api/bookings/$bookingId/attachments") { file(MockMultipartFile("file", "a.png", "image/png", bytes)); cookie(who) }

    private fun cover(tripId: Long, who: Cookie, bytes: ByteArray) =
        mockMvc.multipart("/api/trips/$tripId/cover") { file(MockMultipartFile("file", "c.png", "image/png", bytes)); cookie(who) }

    /** 올린 파일 기록을 비운다 (상한은 attachments·trips의 크기로 센다) */
    private fun clearFiles() {
        jdbc.update("DELETE FROM attachments")
        jdbc.update("UPDATE trips SET cover_key = NULL, cover_size_bytes = NULL")
    }

    @Test
    fun `둘러보기 사용자는 바우처도 표지도 올릴 수 없다`() {
        val demo = login("demo:${UUID.randomUUID()}:me")
        val (trip, booking) = tripWithBooking(demo)
        upload(booking, demo, png(1)).andExpect { status { isForbidden() } }
        cover(trip, demo, png(1)).andExpect { status { isForbidden() } }
    }

    @Test
    fun `여행 합계와 서비스 전체 합계를 넘으면 507`() {
        clearFiles() // 다른 테스트가 올린 것과 섞이지 않게
        val me = login()
        val (trip, booking) = tripWithBooking(me)
        upload(booking, me, png(600)).andExpect { status { is2xxSuccessful() } }
        // 여행 합계 1MB: 600KB + 600KB는 넘는다
        upload(booking, me, png(600)).andExpect { status { isInsufficientStorage() } }
        // 표지를 바꿀 때는 예전 표지를 빼고 센다 (300KB 표지를 300KB로 바꾸기: 600+300 ≤ 1MB)
        cover(trip, me, png(300)).andExpect { status { isOk() } }
        cover(trip, me, png(300)).andExpect { status { isOk() } }

        // 전체 합계 3MB: 지금 900KB + 다른 여행 900KB 두 번이면 넘는다
        val (_, b2) = tripWithBooking(me)
        upload(b2, me, png(900)).andExpect { status { is2xxSuccessful() } }
        val (_, b3) = tripWithBooking(me)
        upload(b3, me, png(900)).andExpect { status { is2xxSuccessful() } }
        val (_, b4) = tripWithBooking(me)
        upload(b4, me, png(900)).andExpect { status { isInsufficientStorage() } }
    }

    @Test
    fun `파일이 DB에 없어도(R2에 둔 경우) 표지와 바우처 크기를 센다`() {
        clearFiles()
        val me = login()
        val (trip, booking) = tripWithBooking(me)
        cover(trip, me, png(600)).andExpect { status { isOk() } }
        upload(booking, me, png(300)).andExpect { status { is2xxSuccessful() } }
        // R2에 저장하면 stored_files에는 아무것도 남지 않는다. 그래도 여행 합계(1MB)는 600+300KB로 세야 한다
        jdbc.update("DELETE FROM stored_files")
        upload(booking, me, png(300)).andExpect { status { isInsufficientStorage() } }
        // 표지를 지우면 그만큼 다시 올릴 수 있다
        mockMvc.delete("/api/trips/$trip/cover") { cookie(me) }.andExpect { status { is2xxSuccessful() } }
        upload(booking, me, png(300)).andExpect { status { is2xxSuccessful() } }
    }
}
