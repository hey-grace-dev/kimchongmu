package dev.kimchongmu.api.realtime

import dev.kimchongmu.api.auth.AuthUser
import dev.kimchongmu.api.common.NotFoundException
import dev.kimchongmu.api.trip.TripRepository
import org.springframework.http.CacheControl
import org.springframework.http.MediaType
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter

/**
 * GET /api/trips/{id}/events — 여행 화면의 실시간 알림(SSE, Server-Sent Events)
 *
 * 쓰기는 지금처럼 REST로 하고, 이 연결로는 "무엇이 바뀌었는지"만 받는다.
 * 브라우저 EventSource는 로그인 쿠키를 그대로 보내므로 다른 API와 같은 방식으로 인증한다.
 * 멤버가 아니면 다른 API와 같은 규칙으로 404 (여행이 있는지조차 알려주지 않는다, common/Errors.kt).
 */
@RestController
class TripEventsController(private val trips: TripRepository, private val hub: TripSseHub) {

    @GetMapping("/api/trips/{tripId}/events", produces = [MediaType.TEXT_EVENT_STREAM_VALUE])
    fun events(user: AuthUser, @PathVariable tripId: Long): ResponseEntity<SseEmitter> {
        trips.roleOf(tripId, user.id) ?: throw NotFoundException("여행을 찾을 수 없어요")
        return ResponseEntity.ok()
            .cacheControl(CacheControl.noStore())
            // nginx 같은 프록시가 응답을 모아 두었다 한꺼번에 보내지 않게 한다
            .header("X-Accel-Buffering", "no")
            .body(hub.subscribe(tripId))
    }
}
