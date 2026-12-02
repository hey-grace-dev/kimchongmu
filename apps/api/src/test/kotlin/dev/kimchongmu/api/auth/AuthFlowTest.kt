package dev.kimchongmu.api.auth

import jakarta.servlet.http.Cookie
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.context.TestConfiguration
import org.springframework.boot.testcontainers.service.connection.ServiceConnection
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Primary
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import org.testcontainers.containers.PostgreSQLContainer
import org.testcontainers.junit.jupiter.Container
import org.testcontainers.junit.jupiter.Testcontainers
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

/**
 * 카카오 로그인 전체 흐름을 진짜 DB(Testcontainers)로 검증한다.
 * 카카오 서버만 가짜(FakeKakao)로 바꿔서, 코드 "good-code"를 주면 정해진 사용자를 돌려준다.
 */
@SpringBootTest(properties = ["app.web-base-url=http://web.test"])
@AutoConfigureMockMvc
@Testcontainers
class AuthFlowTest(
    @Autowired private val mockMvc: MockMvc,
    @Autowired private val jdbc: JdbcTemplate,
) {
    companion object {
        @Container
        @ServiceConnection
        @JvmStatic
        val postgres = PostgreSQLContainer("postgres:16-alpine")
    }

    @TestConfiguration
    class FakeKakaoConfig {
        @Bean
        @Primary
        fun fakeKakao() = object : KakaoClient {
            override fun authorizeUrl(state: String) = "https://kauth.test/authorize?state=$state"
            override fun fetchProfile(code: String) = when (code) {
                "good-code" -> KakaoProfile("kakao-123", "은혜", "https://img.test/a.png")
                "no-nickname" -> KakaoProfile("kakao-456", null, null)
                else -> error("카카오 오류")
            }
        }
    }

    /** 1단계(login)를 실행해서 state 쿠키 값을 얻는다 */
    private fun startLogin(next: String? = null): Pair<String, String> {
        val res = mockMvc.get("/api/auth/kakao/login") { next?.let { param("next", it) } }
            .andExpect { status { isFound() } }.andReturn().response
        val state = res.getCookie(AuthController.STATE_COOKIE)!!.value
        val savedNext = res.getCookie(AuthController.NEXT_COOKIE)!!.value
        assertEquals("https://kauth.test/authorize?state=$state", res.redirectedUrl)
        return state to savedNext
    }

    @Test
    fun `로그인에 성공하면 사용자를 저장하고 로그인 쿠키를 심은 뒤 웹으로 돌려보낸다`() {
        val (state, next) = startLogin(next = "/invite/ABC123")

        val res = mockMvc.get("/api/auth/kakao/callback") {
            param("code", "good-code")
            param("state", state)
            cookie(Cookie(AuthController.STATE_COOKIE, state), Cookie(AuthController.NEXT_COOKIE, next))
        }.andExpect { status { isFound() } }.andReturn().response

        assertEquals("http://web.test/invite/ABC123", res.redirectedUrl)
        val session = res.getCookie(SESSION_COOKIE)
        assertNotNull(session)
        assertTrue(session.isHttpOnly)

        val nickname = jdbc.queryForObject("SELECT nickname FROM users WHERE kakao_id = 'kakao-123'", String::class.java)
        assertEquals("은혜", nickname)

        // 받은 쿠키로 /api/me 를 부르면 내 정보가 나온다
        mockMvc.get("/api/me") { cookie(Cookie(SESSION_COOKIE, session.value)) }.andExpect {
            status { isOk() }
            jsonPath("$.nickname") { value("은혜") }
            jsonPath("$.avatarUrl") { value("https://img.test/a.png") }
        }
    }

    @Test
    fun `state가 쿠키와 다르면 로그인하지 않는다`() {
        val (state, _) = startLogin()
        val res = mockMvc.get("/api/auth/kakao/callback") {
            param("code", "good-code")
            param("state", "someone-elses-state")
            cookie(Cookie(AuthController.STATE_COOKIE, state))
        }.andReturn().response

        assertEquals("http://web.test/login?error=state", res.redirectedUrl)
        assertEquals(null, res.getCookie(SESSION_COOKIE))
    }

    @Test
    fun `카카오에서 취소하거나 카카오가 실패하면 로그인 화면으로 오류와 함께 돌아간다`() {
        val (state, _) = startLogin()
        mockMvc.get("/api/auth/kakao/callback") {
            param("error", "access_denied")
            param("state", state)
            cookie(Cookie(AuthController.STATE_COOKIE, state))
        }.andExpect { redirectedUrl("http://web.test/login?error=cancelled") }

        mockMvc.get("/api/auth/kakao/callback") {
            param("code", "bad-code")
            param("state", state)
            cookie(Cookie(AuthController.STATE_COOKIE, state))
        }.andExpect { redirectedUrl("http://web.test/login?error=kakao") }
    }

    @Test
    fun `닉네임 동의를 안 했으면 기본 닉네임을 쓴다`() {
        val (state, _) = startLogin()
        mockMvc.get("/api/auth/kakao/callback") {
            param("code", "no-nickname")
            param("state", state)
            cookie(Cookie(AuthController.STATE_COOKIE, state))
        }.andExpect { status { isFound() } }

        val nickname = jdbc.queryForObject("SELECT nickname FROM users WHERE kakao_id = 'kakao-456'", String::class.java)
        assertEquals("여행자", nickname)
    }

    @Test
    fun `로그인 쿠키가 없거나 위조되면 401`() {
        mockMvc.get("/api/me").andExpect { status { isUnauthorized() } }
        mockMvc.get("/api/me") { cookie(Cookie(SESSION_COOKIE, "forged.token.value")) }
            .andExpect { status { isUnauthorized() } }
    }

    @Test
    fun `로그아웃하면 로그인 쿠키를 지운다`() {
        val res = mockMvc.post("/api/auth/logout").andExpect { status { isNoContent() } }.andReturn().response
        assertEquals(0, res.getCookie(SESSION_COOKIE)!!.maxAge)
    }

    @Test
    fun `로그인 후 이동 경로는 우리 사이트 안만 허용한다`() {
        assertEquals("/trips/1", AuthController.safeNextPath("/trips/1"))
        assertEquals("/", AuthController.safeNextPath("//evil.com"))
        assertEquals("/", AuthController.safeNextPath("https://evil.com"))
        assertEquals("/", AuthController.safeNextPath("/\\evil.com"))
        assertEquals("/", AuthController.safeNextPath(null))
    }

    @Test
    fun `테스트 전용 로그인은 기본으로 꺼져 있다(주소가 없다)`() {
        mockMvc.post("/api/auth/test-login?name=총무").andExpect { status { isNotFound() } }
    }

    @Test
    fun `로그인 여부 확인은 로그인 안 했어도 200 (user가 null)`() {
        mockMvc.get("/api/auth/session").andExpect {
            status { isOk() }
            jsonPath("$.user") { value(null as Any?) }
        }
        mockMvc.get("/api/auth/session") { cookie(Cookie(SESSION_COOKIE, "가짜-토큰")) }.andExpect {
            status { isOk() }
            jsonPath("$.user") { value(null as Any?) }
        }
    }
}
