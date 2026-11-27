package dev.kimchongmu.api.realtime

import org.slf4j.LoggerFactory
import org.springframework.beans.factory.annotation.Value
import org.springframework.context.event.ContextClosedEvent
import org.springframework.context.event.EventListener
import org.springframework.stereotype.Component
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter
import java.time.Duration
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CopyOnWriteArraySet
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * 이 서버에 붙어 있는 SSE 연결(SseEmitter)을 여행별로 들고 있다가 이벤트를 나눠 보낸다.
 * 서버가 여러 대가 돼도 "내 서버에 붙은 연결" 관리는 각 서버의 몫이라 이 클래스는 그대로 쓴다.
 *
 * 연결 정리: 연결이 끝나거나(onCompletion), 시간이 다 되거나(onTimeout), 오류가 나거나(onError),
 * 보내다 실패하면 목록에서 뺀다. 브라우저 탭이 그냥 닫혀도 서버는 바로 모르기 때문에,
 * heartbeat를 보내다 실패하는 순간 정리된다.
 */
@Component
class TripSseHub(
    @Value("\${app.realtime.heartbeat:25s}") private val heartbeat: Duration,
    @Value("\${app.realtime.emitter-timeout:30m}") private val emitterTimeout: Duration,
) {
    private val log = LoggerFactory.getLogger(javaClass)
    private val emitters = ConcurrentHashMap<Long, MutableSet<SseEmitter>>()

    /**
     * 연결이 오래 조용하면 중간의 프록시·로드밸런서가 끊어 버린다(보통 30~60초).
     * 그보다 짧게 주석 한 줄(": ping")을 보내 연결을 살려 두고, 죽은 연결도 찾아낸다.
     */
    private val scheduler = Executors.newSingleThreadScheduledExecutor { r ->
        Thread(r, "sse-heartbeat").apply { isDaemon = true }
    }.also {
        it.scheduleAtFixedRate(::sendHeartbeats, heartbeat.toMillis(), heartbeat.toMillis(), TimeUnit.MILLISECONDS)
    }

    fun subscribe(tripId: Long): SseEmitter {
        // 시간이 다 되면 서버가 연결을 닫고, 브라우저 EventSource가 알아서 다시 연결한다.
        // 무한정 열어 두지 않아야 놓친 정리가 있어도 언젠가는 회수된다.
        val emitter = SseEmitter(emitterTimeout.toMillis())
        // 추가와 (remove의) 빈 목록 삭제가 엇갈리지 않도록 맵의 compute 안에서 한 번에 한다
        emitters.compute(tripId) { _, set -> (set ?: CopyOnWriteArraySet()).apply { add(emitter) } }
        emitter.onCompletion { remove(tripId, emitter) }
        emitter.onTimeout { emitter.complete() }
        emitter.onError { remove(tripId, emitter) }

        // 첫 메시지: 다시 연결할 때 기다릴 시간(retry)을 알려 주고, 응답 헤더를 바로 내보내 연결을 연다.
        trySend(tripId, emitter, SseEmitter.event().reconnectTime(RECONNECT_MILLIS).comment("connected"))
        return emitter
    }

    fun broadcast(event: TripEvent) {
        val targets = emitters[event.tripId] ?: return
        targets.forEach { emitter ->
            trySend(event.tripId, emitter, SseEmitter.event().name(event.type).data(event.data))
        }
    }

    /** 테스트·모니터링용: 이 여행에 지금 붙어 있는 연결 수 */
    fun subscriberCount(tripId: Long): Int = emitters[tripId]?.size ?: 0

    private fun sendHeartbeats() {
        emitters.forEach { (tripId, set) ->
            set.forEach { trySend(tripId, it, SseEmitter.event().comment("ping")) }
        }
    }

    private fun trySend(tripId: Long, emitter: SseEmitter, event: SseEmitter.SseEventBuilder) {
        try {
            emitter.send(event)
        } catch (e: Exception) {
            // 상대가 이미 떠난 연결. send가 IOException을 던진 경우 completeWithError는 부르지 않는다
            // (서블릿 컨테이너가 오류를 알리고 Spring이 정리한다 — ResponseBodyEmitter 문서).
            log.debug("SSE 전송 실패, 연결 정리: trip={} {}", tripId, e.toString())
            remove(tripId, emitter)
        }
    }

    private fun remove(tripId: Long, emitter: SseEmitter) {
        emitters.computeIfPresent(tripId) { _, set ->
            set.remove(emitter)
            set.ifEmpty { null } // 아무도 안 보는 여행은 맵에서 지운다
        }
    }

    /**
     * 서버를 끌 때 열린 연결을 먼저 닫는다.
     * Spring Boot는 종료할 때 진행 중인 요청이 끝나기를 최대 30초 기다리는데(graceful shutdown),
     * SSE 연결은 스스로 끝나지 않아서 배포 때마다 30초를 꽉 채워 기다리게 된다.
     * ContextClosedEvent는 그 기다림이 시작되기 전에 오므로(@PreDestroy는 기다림이 끝난 뒤라 늦다)
     * 여기서 닫으면 바로 종료되고, 브라우저는 3초 뒤 새 서버로 다시 연결한다.
     */
    @EventListener(ContextClosedEvent::class)
    fun shutdown() {
        scheduler.shutdownNow()
        emitters.values.forEach { set -> set.forEach { runCatching { it.complete() } } }
        emitters.clear()
    }

    private companion object {
        const val RECONNECT_MILLIS = 3_000L
    }
}
