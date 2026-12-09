package dev.kimchongmu.api.common

import dev.kimchongmu.api.auth.SESSION_COOKIE
import dev.kimchongmu.api.auth.SessionTokens
import jakarta.servlet.FilterChain
import jakarta.servlet.http.HttpServletRequest
import jakarta.servlet.http.HttpServletResponse
import org.springframework.beans.factory.annotation.Value
import org.springframework.stereotype.Component
import org.springframework.web.filter.OncePerRequestFilter
import java.time.Clock
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger

/**
 * 요청 횟수 제한. 한 사람이 짧은 시간에 API를 너무 많이 부르면(스크립트·실수로 도는 반복 등) 429로 거절한다.
 *
 * - 누구로 세나: 로그인했으면 사용자 id, 아니면 IP (Vercel이 붙여 주는 X-Forwarded-For의 첫 주소)
 * - 얼마나: 1분 창마다 읽기(GET) 300번, 쓰기(POST·PUT·PATCH·DELETE) 60번 (설정으로 바꿀 수 있다)
 * - 서버 한 대 기준 메모리 계산이다. 서버를 여러 대로 늘리면 Redis 같은 공용 저장소로 옮긴다.
 * - 빼는 것: 상태 확인(/api/health, /actuator), 실시간 연결(/events), 아침 알림(/api/internal)
 */
@Component
class RateLimitFilter(
    private val tokens: SessionTokens,
    @Value("\${app.rate-limit.reads-per-minute:300}") private val readsPerMinute: Int,
    @Value("\${app.rate-limit.writes-per-minute:60}") private val writesPerMinute: Int,
    private val clock: Clock = Clock.systemUTC(),
) : OncePerRequestFilter() {

    private class Window(val minute: Long) {
        val reads = AtomicInteger()
        val writes = AtomicInteger()
    }

    private val windows = ConcurrentHashMap<String, Window>()

    override fun shouldNotFilter(request: HttpServletRequest): Boolean {
        val path = request.requestURI
        return !path.startsWith("/api/") || path == "/api/health" || path.endsWith("/events") || path.startsWith("/api/internal/")
    }

    override fun doFilterInternal(request: HttpServletRequest, response: HttpServletResponse, chain: FilterChain) {
        val minute = clock.millis() / 60_000
        val window = windows.compute(clientKey(request)) { _, w -> if (w == null || w.minute != minute) Window(minute) else w }!!
        val isWrite = request.method != "GET" && request.method != "HEAD" && request.method != "OPTIONS"
        val count = if (isWrite) window.writes.incrementAndGet() else window.reads.incrementAndGet()
        val limit = if (isWrite) writesPerMinute else readsPerMinute
        if (count > limit) {
            response.status = 429
            response.setHeader("Retry-After", (60 - (clock.millis() / 1000) % 60).toString())
            response.contentType = "application/json;charset=UTF-8"
            response.writer.write("""{"message":"요청이 너무 많아요. 잠시 뒤 다시 시도해 주세요"}""")
            return
        }
        if (windows.size > 10_000) windows.entries.removeIf { it.value.minute != minute } // 지난 창 정리
        chain.doFilter(request, response)
    }

    private fun clientKey(request: HttpServletRequest): String {
        val token = request.cookies?.firstOrNull { it.name == SESSION_COOKIE }?.value
        token?.let(tokens::verify)?.let { return "u:$it" }
        val forwarded = request.getHeader("X-Forwarded-For")?.substringBefore(',')?.trim()
        return "ip:" + (forwarded?.takeIf { it.isNotEmpty() } ?: request.remoteAddr)
    }
}
