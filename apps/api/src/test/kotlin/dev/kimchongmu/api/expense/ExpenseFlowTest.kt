package dev.kimchongmu.api.expense

import com.fasterxml.jackson.databind.ObjectMapper
import dev.kimchongmu.api.auth.SESSION_COOKIE
import dev.kimchongmu.api.auth.SessionTokens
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
import java.math.BigDecimal
import java.time.LocalDate
import java.util.UUID

/** 지출 기록 → 정산 흐름을 진짜 DB로 검증한다. 환율 서비스만 가짜로 바꾼다(외부 API를 부르지 않게). */
@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class ExpenseFlowTest(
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

    @TestConfiguration
    class FakeRates {
        @Bean
        @Primary
        fun fakeRateClient() = object : ExchangeRateClient {
            override fun latest(from: String, to: String) =
                if (from == "HKD" && to == "KRW") ExchangeRate(from, to, BigDecimal("169.37"), LocalDate.of(2026, 12, 1)) else null
        }
    }

    private data class Login(val id: Long, val cookie: Cookie)

    private fun loginAs(nickname: String): Login {
        val user = users.upsertByKakaoId("k-${UUID.randomUUID()}", nickname, null)
        return Login(user.id, Cookie(SESSION_COOKIE, tokens.issue(user.id)))
    }

    private fun readMap(body: String) = json.readValue(body, Map::class.java)

    /** 기준 통화 KRW 여행에 3명 (총무 A, 친구 B, C) */
    private fun tripOfThree(): Pair<Long, List<Login>> {
        val a = loginAs("A")
        val trip = readMap(
            mockMvc.post("/api/trips") {
                cookie(a.cookie); contentType = MediaType.APPLICATION_JSON; content = """{"title":"여행","baseCurrency":"KRW"}"""
            }.andReturn().response.contentAsString,
        )
        val b = loginAs("B")
        val c = loginAs("C")
        listOf(b, c).forEach { mockMvc.post("/api/invites/${trip["inviteCode"]}/join") { cookie(it.cookie) } }
        return (trip["id"] as Number).toLong() to listOf(a, b, c)
    }

    private fun addExpense(tripId: Long, who: Login, body: String) =
        mockMvc.post("/api/trips/$tripId/expenses") {
            cookie(who.cookie); contentType = MediaType.APPLICATION_JSON; content = body
        }

    @Test
    fun `받는 사람이 등록한 송금 링크가 정산 송금 목록에 붙고, 허용하지 않는 주소는 거절한다`() {
        val (tripId, people) = tripOfThree()
        val (a, _, c) = people
        val all = people.joinToString(",") { it.id.toString() }
        addExpense(tripId, a, """{"title":"숙소","amount":90000,"currency":"KRW","rateToBase":1,"payerId":${a.id},"participantIds":[$all]}""")

        val put = { who: Login, link: String? ->
            mockMvc.put("/api/me/payment-link") {
                cookie(who.cookie); contentType = MediaType.APPLICATION_JSON
                content = json.writeValueAsString(mapOf("link" to link))
            }
        }
        put(a, "https://evil.example/toss.me/minji").andExpect { status { isBadRequest() } }
        put(a, " toss.me/minji ").andExpect { status { isOk() }; jsonPath("$.link") { value("https://toss.me/minji") } }
        mockMvc.get("/api/me") { cookie(a.cookie) }.andExpect { jsonPath("$.paymentLink") { value("https://toss.me/minji") } }

        mockMvc.get("/api/trips/$tripId/settlement") { cookie(c.cookie) }.andExpect {
            jsonPath("$.transfers[0].to.id") { value(a.id) }
            jsonPath("$.transfers[0].toPaymentLink") { value("https://toss.me/minji") }
        }
        // 지우면 목록에서도 사라진다
        put(a, null).andExpect { status { isOk() } }
        mockMvc.get("/api/trips/$tripId/settlement") { cookie(c.cookie) }.andExpect {
            jsonPath("$.transfers[0].toPaymentLink") { doesNotExist() }
        }
    }

    @Test
    fun `여러 통화로 쓴 지출을 기준 통화로 바꿔 정산하고 송금 목록을 만든다`() {
        val (tripId, people) = tripOfThree()
        val (a, b, c) = people
        val all = people.joinToString(",") { it.id.toString() }
        // A가 저녁 HKD 600.00 (3명), B가 택시 30000원 (3명)
        addExpense(tripId, a, """{"title":"저녁","amount":60000,"currency":"HKD","rateToBase":169.37,"payerId":${a.id},"participantIds":[$all]}""")
            .andExpect {
                status { isCreated() }
                jsonPath("$.amountInBase") { value(101622) } // 600 × 169.37
                jsonPath("$.shares.length()") { value(3) }
            }
        addExpense(tripId, b, """{"title":"택시","amount":30000,"currency":"KRW","rateToBase":1,"payerId":${b.id},"participantIds":[$all]}""")

        // 총 131622원, 한 사람 몫 43874원 → A +57748, B -13874, C -43874
        mockMvc.get("/api/trips/$tripId/settlement") { cookie(c.cookie) }.andExpect {
            status { isOk() }
            jsonPath("$.baseCurrency") { value("KRW") }
            jsonPath("$.totalSpent") { value(131622) }
            jsonPath("$.transfers.length()") { value(2) }
            jsonPath("$.transfers[0].from.nickname") { value("C") }
            jsonPath("$.transfers[0].to.nickname") { value("A") }
            jsonPath("$.transfers[0].amount") { value(43874) }
            jsonPath("$.transfers[1].from.nickname") { value("B") }
            jsonPath("$.transfers[1].amount") { value(13874) }
        }
        mockMvc.get("/api/trips/$tripId/expenses") { cookie(c.cookie) }.andExpect {
            jsonPath("$.length()") { value(2) }
            jsonPath("$[0].canDelete") { value(false) } // C는 기록·결제하지 않았다
        }
    }

    @Test
    fun `기준 통화 지출의 환율은 1이어야 하고, 금액·사람·통화가 이상하면 400`() {
        val (tripId, people) = tripOfThree()
        val (a, _, _) = people
        val stranger = loginAs("모르는 사람")
        listOf(
            """{"title":"택시","amount":10000,"currency":"KRW","rateToBase":2,"payerId":${a.id},"participantIds":[${a.id}]}""",
            """{"title":"택시","amount":0,"currency":"KRW","rateToBase":1,"payerId":${a.id},"participantIds":[${a.id}]}""",
            """{"title":"택시","amount":100,"currency":"XYZ","rateToBase":1,"payerId":${a.id},"participantIds":[${a.id}]}""",
            """{"title":"택시","amount":100,"currency":"HKD","rateToBase":0,"payerId":${a.id},"participantIds":[${a.id}]}""",
            """{"title":"택시","amount":100,"currency":"KRW","rateToBase":1,"payerId":${a.id},"participantIds":[]}""",
            """{"title":"택시","amount":100,"currency":"KRW","rateToBase":1,"payerId":${stranger.id},"participantIds":[${a.id}]}""",
        ).forEach { body -> addExpense(tripId, a, body).andExpect { status { isBadRequest() } } }
    }

    @Test
    fun `멤버가 아니면 지출·정산을 볼 수 없고, 지우기는 기록한 사람·낸 사람·총무만`() {
        val (tripId, people) = tripOfThree()
        val (a, b, c) = people
        val stranger = loginAs("모르는 사람")
        mockMvc.get("/api/trips/$tripId/settlement") { cookie(stranger.cookie) }.andExpect { status { isNotFound() } }
        mockMvc.get("/api/trips/$tripId/expenses") { cookie(stranger.cookie) }.andExpect { status { isNotFound() } }

        // B가 기록, 낸 사람도 B
        val id = readMap(
            addExpense(tripId, b, """{"title":"커피","amount":9000,"currency":"KRW","rateToBase":1,"payerId":${b.id},"participantIds":[${b.id},${c.id}]}""")
                .andReturn().response.contentAsString,
        )["id"]
        mockMvc.delete("/api/expenses/$id") { cookie(c.cookie) }.andExpect { status { isForbidden() } }
        mockMvc.delete("/api/expenses/$id") { cookie(a.cookie) }.andExpect { status { isNoContent() } } // 총무
        mockMvc.get("/api/trips/$tripId/settlement") { cookie(a.cookie) }.andExpect {
            jsonPath("$.totalSpent") { value(0) }
            jsonPath("$.transfers.length()") { value(0) }
        }
    }

    @Test
    fun `환율 조회는 지원하는 통화만, 같은 통화는 1`() {
        val (_, people) = tripOfThree()
        val a = people[0]
        mockMvc.get("/api/exchange-rates?from=hkd&to=KRW") { cookie(a.cookie) }.andExpect {
            status { isOk() }
            jsonPath("$.rate") { value(169.37) }
        }
        mockMvc.get("/api/exchange-rates?from=KRW&to=KRW") { cookie(a.cookie) }.andExpect { jsonPath("$.rate") { value(1) } }
        mockMvc.get("/api/exchange-rates?from=TWD&to=KRW") { cookie(a.cookie) }.andExpect { status { isNotFound() } }
        mockMvc.get("/api/exchange-rates?from=HKD&to=KRW").andExpect { status { isUnauthorized() } }
    }
}
