package dev.kimchongmu.api.realtime

import org.springframework.stereotype.Component
import org.springframework.transaction.event.TransactionPhase
import org.springframework.transaction.event.TransactionalEventListener

/**
 * 이벤트를 "같은 여행을 구독 중인 모든 서버의 연결"까지 전달하는 통로.
 * - 지금: [InMemoryTripEventPublisher] — 서버가 한 대라서 바로 이 서버의 [TripSseHub]로 넘긴다.
 * - 나중에(서버 여러 대): Redis 구현이 PUBLISH 하고, 서버마다 SUBSCRIBE 해 받은 이벤트를 자기 [TripSseHub]로 넘긴다.
 *   이 인터페이스의 구현만 바꾸면 되고, 서비스·컨트롤러는 그대로 둔다.
 */
interface TripEventPublisher {
    fun publish(event: TripEvent)
}

@Component
class InMemoryTripEventPublisher(private val hub: TripSseHub) : TripEventPublisher {
    override fun publish(event: TripEvent) = hub.broadcast(event)
}

/**
 * 서비스는 Spring의 ApplicationEventPublisher로 [TripEvent]를 내기만 하고,
 * 여기서 트랜잭션이 커밋된 뒤(AFTER_COMMIT)에만 [TripEventPublisher]로 넘긴다.
 *
 * 커밋 전에 보내면: 이벤트를 받은 친구 화면이 목록을 다시 불러올 때 아직 커밋되지 않아 예전 값을 보거나,
 * 롤백된 변경을 알리게 된다.
 *
 * 주의: 트랜잭션 밖에서 발행한 이벤트는 여기로 오지 않는다(fallbackExecution = false).
 * 이벤트를 내는 서비스 함수에는 반드시 @Transactional을 붙인다.
 */
@Component
class TripEventRelay(private val publisher: TripEventPublisher) {
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    fun afterCommit(event: TripEvent) = publisher.publish(event)
}
