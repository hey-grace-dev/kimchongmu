package dev.kimchongmu.api.health

import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest
import org.springframework.test.context.TestPropertySource
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get

@WebMvcTest(HealthController::class)
@TestPropertySource(properties = ["app.version=test", "app.web-origins=http://localhost:3000"])
class HealthControllerTest(@Autowired private val mockMvc: MockMvc) {

    @Test
    fun `헬스 체크는 상태와 버전을 돌려준다`() {
        mockMvc.get("/api/health").andExpect {
            status { isOk() }
            jsonPath("$.status") { value("ok") }
            jsonPath("$.version") { value("test") }
        }
    }
}
