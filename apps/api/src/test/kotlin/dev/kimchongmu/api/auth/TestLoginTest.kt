package dev.kimchongmu.api.auth

import dev.kimchongmu.api.user.UserRepository
import org.junit.jupiter.api.Test
import org.mockito.Mockito.mock
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.testcontainers.service.connection.ServiceConnection
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import org.testcontainers.containers.PostgreSQLContainer
import org.testcontainers.junit.jupiter.Container
import org.testcontainers.junit.jupiter.Testcontainers
import kotlin.test.assertFailsWith

/** 테스트 전용 로그인: 켰을 때만 동작하고, 운영 설정과 함께 켜면 서버가 시작하지 않는다 */
@SpringBootTest(properties = ["app.auth.test-login=true"])
@AutoConfigureMockMvc
@Testcontainers
class TestLoginTest(@Autowired private val mockMvc: MockMvc) {
    companion object {
        @Container
        @ServiceConnection
        @JvmStatic
        val postgres = PostgreSQLContainer("postgres:16-alpine")
    }

    @Test
    fun `이름으로 로그인하면 쿠키가 생기고, 같은 이름은 같은 사용자다`() {
        val first = mockMvc.post("/api/auth/test-login?name=총무").andExpect { status { isOk() } }.andReturn().response
        val cookie = first.getCookie(SESSION_COOKIE)!!
        mockMvc.get("/api/me") { cookie(cookie) }.andExpect { jsonPath("$.nickname") { value("총무") } }

        val again = mockMvc.post("/api/auth/test-login?name=총무").andReturn().response.contentAsString
        assert(again == first.contentAsString) { "같은 이름이면 같은 사용자여야 함" }

        mockMvc.post("/api/auth/test-login?name=bad name!").andExpect { status { isBadRequest() } }
    }

    @Test
    fun `운영 설정(secure cookie)과 함께 켜면 만들어지지 않는다`() {
        val prod = AuthProperties(jwtSecret = "x".repeat(40), sessionDays = 30, secureCookie = true)
        assertFailsWith<IllegalStateException> {
            TestLoginController(mock(UserRepository::class.java), mock(SessionTokens::class.java), prod)
        }
    }
}
