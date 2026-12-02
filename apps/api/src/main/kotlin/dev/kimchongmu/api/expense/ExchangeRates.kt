package dev.kimchongmu.api.expense

import com.fasterxml.jackson.annotation.JsonIgnoreProperties
import org.springframework.stereotype.Component
import org.springframework.web.client.HttpClientErrorException
import org.springframework.web.client.RestClient
import org.springframework.web.client.body
import java.math.BigDecimal
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.util.concurrent.ConcurrentHashMap

data class ExchangeRate(val from: String, val to: String, val rate: BigDecimal, val date: LocalDate)

/**
 * 환율 조회. 지출을 기록할 때 "지금 환율"을 미리 채워 주는 데만 쓴다(사용자가 고칠 수 있다).
 * 정산 계산은 지출마다 저장해 둔 환율(rate_to_base)을 쓰므로, 이 서비스가 멈춰도 정산은 된다.
 * 테스트에서는 가짜 구현으로 바꿔 끼운다.
 */
interface ExchangeRateClient {
    /** 지원하지 않는 통화면 null */
    fun latest(from: String, to: String): ExchangeRate?
}

/**
 * Frankfurter(https://frankfurter.dev): 유럽중앙은행(ECB) 기준 환율, 키 없이 무료.
 * 하루에 한 번(평일) 바뀌므로 6시간 캐시해 같은 통화쌍을 매번 묻지 않는다.
 * 대만달러(TWD)·베트남동(VND)처럼 ECB가 발표하지 않는 통화는 null → 화면에서 직접 입력.
 */
@Component
class FrankfurterClient(builder: RestClient.Builder) : ExchangeRateClient {
    private val http = builder.baseUrl("https://api.frankfurter.dev").build()
    private val clock: Clock = Clock.systemUTC()
    private val cache = ConcurrentHashMap<String, Pair<Instant, ExchangeRate?>>()

    override fun latest(from: String, to: String): ExchangeRate? {
        val key = "$from-$to"
        cache[key]?.let { (at, rate) -> if (Duration.between(at, clock.instant()) < TTL) return rate }
        val rate = try {
            http.get().uri("/v1/latest?base={from}&symbols={to}", from, to).retrieve().body<Response>()
                ?.let { r -> r.rates[to]?.let { ExchangeRate(from, to, it, r.date) } }
        } catch (e: HttpClientErrorException.NotFound) {
            null // 지원하지 않는 통화
        }
        cache[key] = clock.instant() to rate
        return rate
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    private data class Response(val date: LocalDate, val rates: Map<String, BigDecimal>)

    companion object {
        private val TTL = Duration.ofHours(6)
    }
}
