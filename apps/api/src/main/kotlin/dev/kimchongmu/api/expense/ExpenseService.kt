package dev.kimchongmu.api.expense

import dev.kimchongmu.api.common.BadRequestException
import dev.kimchongmu.api.common.ForbiddenException
import dev.kimchongmu.api.common.NotFoundException
import dev.kimchongmu.api.realtime.TripEvent
import dev.kimchongmu.api.trip.Member
import dev.kimchongmu.api.trip.ROLE_ORGANIZER
import dev.kimchongmu.api.trip.TripRepository
import org.springframework.context.ApplicationEventPublisher
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.math.BigDecimal
import java.time.LocalDate
import java.time.OffsetDateTime
import java.util.Currency

data class CreateExpenseCommand(
    val title: String,
    /** 지출 통화의 최소 단위 정수 (예: HKD 123.45 → 12345, KRW 10000 → 10000) */
    val amount: Long,
    val currency: String,
    /** 지출 통화 1단위 = 여행 기준 통화 몇 단위 */
    val rateToBase: BigDecimal,
    val payerId: Long,
    /** 이 지출을 나눌 사람들. 똑같이 나눈다 */
    val participantIds: List<Long>,
    val spentAt: OffsetDateTime?,
)

data class SettlementView(
    val baseCurrency: String,
    val totalSpent: Long,
    val members: List<Member>,
    val result: Settlement.Result,
)

/**
 * 정산 규칙
 * - 여행 멤버만 보고 기록할 수 있다(아니면 404). 낸 사람·나눌 사람도 그 여행 멤버여야 한다(400).
 * - 기준 통화로 쓴 지출은 환율이 1이어야 한다(400). 다른 통화면 환율은 0보다 커야 한다.
 * - 지우기는 기록한 사람·낸 사람·총무만(403).
 * - 바뀌면 expense.created/deleted 이벤트 → 같은 여행을 보는 멤버의 지출 목록과 정산 결과가 다시 불러와진다.
 */
@Service
class ExpenseService(
    private val expenses: ExpenseRepository,
    private val trips: TripRepository,
    private val rates: ExchangeRateClient,
    private val events: ApplicationEventPublisher,
) {

    fun list(tripId: Long, userId: Long): List<Expense> {
        requireMember(tripId, userId)
        return expenses.listForTrip(tripId)
    }

    @Transactional
    fun create(tripId: Long, userId: Long, cmd: CreateExpenseCommand): Expense {
        requireMember(tripId, userId)
        val trip = trips.findById(tripId)!!
        val title = cmd.title.trim()
        if (title.isEmpty()) throw BadRequestException("어디에 썼는지 적어 주세요")
        if (cmd.amount <= 0) throw BadRequestException("금액은 0보다 커야 해요")
        val currency = cmd.currency.uppercase()
        if (runCatching { Currency.getInstance(currency) }.isFailure) throw BadRequestException("알 수 없는 통화예요")
        if (cmd.rateToBase <= BigDecimal.ZERO) throw BadRequestException("환율은 0보다 커야 해요")
        if (currency == trip.baseCurrency && cmd.rateToBase.compareTo(BigDecimal.ONE) != 0) {
            throw BadRequestException("기준 통화로 쓴 지출의 환율은 1이에요")
        }
        val people = cmd.participantIds.distinct()
        if (people.isEmpty()) throw BadRequestException("나눌 사람을 한 명 이상 골라 주세요")
        if ((people + cmd.payerId).any { trips.roleOf(tripId, it) == null }) {
            throw BadRequestException("낸 사람과 나눌 사람은 여행 멤버 중에서 골라 주세요")
        }

        val shares = people.zip(Settlement.splitEqually(cmd.amount, people.size)).toMap()
        val id = expenses.insert(tripId, title, cmd.amount, currency, cmd.rateToBase, cmd.payerId, userId, cmd.spentAt, shares)
        events.publishEvent(TripEvent(tripId, TripEvent.EXPENSE_CREATED, mapOf("expenseId" to id)))
        return expenses.findById(id)!!
    }

    @Transactional
    fun delete(expenseId: Long, userId: Long) {
        val expense = expenses.findById(expenseId) ?: throw NotFoundException("지출을 찾을 수 없어요")
        val role = trips.roleOf(expense.tripId, userId) ?: throw NotFoundException("지출을 찾을 수 없어요")
        if (expense.createdBy != userId && expense.payer.userId != userId && role != ROLE_ORGANIZER) {
            throw ForbiddenException("기록한 사람·낸 사람·총무만 지울 수 있어요")
        }
        expenses.delete(expenseId)
        events.publishEvent(TripEvent(expense.tripId, TripEvent.EXPENSE_DELETED, mapOf("expenseId" to expenseId)))
    }

    fun settlement(tripId: Long, userId: Long): SettlementView {
        requireMember(tripId, userId)
        val trip = trips.findById(tripId)!!
        val members = trips.members(tripId)
        val inputs = expenses.listForTrip(tripId).map { e ->
            Settlement.ExpenseInput(e.payer.userId, e.amount, e.currency, e.rateToBase, e.shares.associate { it.person.userId to it.amount })
        }
        val result = Settlement.settle(members.map { it.userId }, inputs, trip.baseCurrency)
        return SettlementView(trip.baseCurrency, result.totalSpent, members, result)
    }

    /** 지출 기록 화면에서 "지금 환율"을 미리 채울 때. 지원하지 않는 통화면 404 → 화면에서 직접 입력 */
    fun latestRate(from: String, to: String): ExchangeRate {
        val f = from.uppercase()
        val t = to.uppercase()
        if (f == t) return ExchangeRate(f, t, BigDecimal.ONE, LocalDate.now())
        return rates.latest(f, t) ?: throw NotFoundException("이 통화의 환율은 직접 입력해 주세요")
    }

    private fun requireMember(tripId: Long, userId: Long) {
        trips.roleOf(tripId, userId) ?: throw NotFoundException("여행을 찾을 수 없어요")
    }
}
