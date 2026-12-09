package dev.kimchongmu.api.common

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

/** 요청 횟수 제한: 사람마다 따로 세고, 넘으면 429. 상태 확인 주소는 세지 않는다 */
@SpringBootTest(properties = ["app.rate-limit.reads-per-minute=5", "app.rate-limit.writes-per-minute=2"])
@AutoConfigureMockMvc
@Testcontainers
class RateLimitTest(
    @Autowired private val mockMvc: MockMvc,
    @Autowired private val users: UserRepository,
    @Autowired private val tokens: SessionTokens,
) {
    companion object {
        @Container
        @ServiceConnection
        @JvmStatic
        val postgres = PostgreSQLContainer("postgres:16-alpine")
    }

    private fun login() = Cookie(SESSION_COOKIE, tokens.issue(users.upsertByKakaoId("k-${UUID.randomUUID()}", "민지", null).id))

    @Test
    fun `쓰기는 1분에 정해진 횟수까지, 넘으면 429이고 다른 사람은 영향 없다`() {
        val me = login()
        val create = { who: Cookie ->
            mockMvc.post("/api/trips") { cookie(who); contentType = MediaType.APPLICATION_JSON; content = """{"title":"여행"}""" }
        }
        // 분이 바뀌는 순간에 걸리면 창이 새로 시작될 수 있어, 넘칠 때까지 넉넉히 불러 본다
        val statuses = (1..6).map { create(me).andReturn().response.status }
        check(429 in statuses) { "429가 없음: $statuses" }
        create(login()).andExpect { status { is2xxSuccessful() } }
    }

    @Test
    fun `상태 확인은 세지 않는다`() {
        repeat(20) { mockMvc.get("/api/health").andExpect { status { isOk() } } }
    }
}
