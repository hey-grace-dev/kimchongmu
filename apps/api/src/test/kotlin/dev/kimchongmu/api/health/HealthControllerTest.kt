package dev.kimchongmu.api.health

import dev.kimchongmu.api.auth.SessionTokens
import org.junit.jupiter.api.Test
import org.springframework.test.context.bean.override.mockito.MockitoBean
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest
import org.springframework.test.context.TestPropertySource
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get

@WebMvcTest(HealthController::class)
@TestPropertySource(properties = ["app.version=test", "app.web-origins=http://localhost:3000"])
class HealthControllerTest(@Autowired private val mockMvc: MockMvc) {

    // WebConfig가 로그인 장치(AuthUserArgumentResolver)를 쓰므로, 이 가벼운 테스트에서는 가짜로 채운다
    @MockitoBean
    private lateinit var sessionTokens: SessionTokens

    @Test
    fun `헬스 체크는 상태와 버전을 돌려준다`() {
        mockMvc.get("/api/health").andExpect {
            status { isOk() }
            jsonPath("$.status") { value("ok") }
            jsonPath("$.version") { value("test") }
        }
    }
}
