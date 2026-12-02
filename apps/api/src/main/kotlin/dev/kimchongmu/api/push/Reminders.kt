package dev.kimchongmu.api.push

import dev.kimchongmu.api.trip.TripRepository
import dev.kimchongmu.api.user.UserRepository
import org.springframework.core.task.TaskExecutor
import org.springframework.stereotype.Component
import org.springframework.stereotype.Service
import org.springframework.transaction.event.TransactionPhase
import org.springframework.transaction.event.TransactionalEventListener
import java.time.LocalDate
import java.time.temporal.ChronoUnit

/** 누군가 할 일을 다른 사람에게 맡겼다 (BookingService가 낸다) */
data class BookingAssigned(val tripId: Long, val bookingId: Long, val bookingTitle: String, val assigneeId: Long, val actorId: Long)

/**
 * 바로 보내는 알림: "○○님이 '호텔 예약'을 맡겼어요"
 * - 커밋된 뒤에만 보낸다(롤백된 변경을 알리지 않게).
 * - 구글·애플 서버로 보내는 데 시간이 걸리므로 요청을 붙잡지 않게 다른 스레드에서 보낸다.
 */
@Component
class AssignmentNotifier(
    private val push: PushService,
    private val trips: TripRepository,
    private val users: UserRepository,
    private val executor: TaskExecutor,
) {
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    fun onAssigned(e: BookingAssigned) {
        if (!push.enabled) return
        executor.execute {
            val trip = trips.findById(e.tripId) ?: return@execute
            val actor = users.findById(e.actorId)?.nickname ?: "친구"
            push.notify(
                e.assigneeId,
                PushMessage(
                    title = trip.title,
                    body = "${actor}님이 '${e.bookingTitle}'을(를) 맡겼어요",
                    url = "/trips/${e.tripId}/bookings",
                    tag = "booking-${e.bookingId}",
                ),
            )
        }
    }
}

/**
 * 아침 알림 (매일 09시, GitHub Actions가 깨운다)
 * - 담당자: 오늘·내일 마감이거나 마감이 지난 할 일 (여행별로 한 건으로 묶어서)
 * - 총무: 1주일 안에 출발하는데 아직 안 끝난 예약이 있으면 "예약 누락" 알림
 * - 같은 날 두 번 돌아도 한 번만 간다 (notification_log)
 */
@Service
class DailyReminderService(private val repo: PushRepository, private val push: PushService) {

    fun run(today: LocalDate): Int {
        if (!push.enabled) return 0
        var sent = 0

        repo.dueTodos(today).groupBy { it.userId to it.tripId }.forEach { (key, todos) ->
            val (userId, tripId) = key
            val overdue = todos.count { it.dueDate < today }
            val dueToday = todos.count { it.dueDate == today }
            val dueTomorrow = todos.size - overdue - dueToday
            val summary = listOfNotNull(
                "마감 지남 $overdue".takeIf { overdue > 0 },
                "오늘 마감 $dueToday".takeIf { dueToday > 0 },
                "내일 마감 $dueTomorrow".takeIf { dueTomorrow > 0 },
            ).joinToString(" · ")
            val names = todos.first().title + if (todos.size > 1) " 외 ${todos.size - 1}개" else ""
            val message = PushMessage(todos.first().tripTitle, "$summary: $names", "/trips/$tripId/bookings", "due-$tripId")
            if (push.notifyOnce(userId, "due:$today:$tripId", message)) sent++
        }

        repo.tripsMissingBookings(today).forEach { t ->
            val days = ChronoUnit.DAYS.between(today, t.startDate)
            val dday = if (days == 0L) "오늘 출발" else "출발 D-$days"
            val message = PushMessage(t.tripTitle, "${dday}인데 아직 안 끝난 예약·할 일이 ${t.openCount}개 있어요", "/trips/${t.tripId}/bookings", "missing-${t.tripId}")
            if (push.notifyOnce(t.organizerId, "missing:$today:${t.tripId}", message)) sent++
        }
        return sent
    }
}
