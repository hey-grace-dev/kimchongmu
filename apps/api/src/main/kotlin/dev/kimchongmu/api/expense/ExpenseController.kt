package dev.kimchongmu.api.expense

import dev.kimchongmu.api.auth.AuthUser
import dev.kimchongmu.api.trip.isOrganizer
import dev.kimchongmu.api.trip.TripRepository
import dev.kimchongmu.api.user.UserRepository
import jakarta.validation.Valid
import jakarta.validation.constraints.NotBlank
import jakarta.validation.constraints.Size
import org.springframework.http.HttpStatus
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController
import java.math.BigDecimal
import java.time.LocalDate
import java.time.OffsetDateTime

data class CreateExpenseRequest(
    @field:NotBlank(message = "어디에 썼는지 적어 주세요")
    @field:Size(max = 200)
    val title: String,
    val amount: Long,
    val currency: String,
    val rateToBase: BigDecimal,
    val payerId: Long,
    val participantIds: List<Long>,
    val spentAt: OffsetDateTime? = null,
)

data class PersonResponse(val id: Long, val nickname: String, val avatarUrl: String?)

data class ShareResponse(val person: PersonResponse, val amount: Long)

data class ExpenseResponse(
    val id: Long,
    val title: String,
    /** 지출 통화 최소 단위 */
    val amount: Long,
    val currency: String,
    val rateToBase: BigDecimal,
    /** 여행 기준 통화로 바꾼 금액(최소 단위) */
    val amountInBase: Long,
    val payer: PersonResponse,
    val shares: List<ShareResponse>,
    /** 지우기 버튼을 보여줄지 (실제 권한 검사는 서버가 다시 한다) */
    val canDelete: Boolean,
    val spentAt: OffsetDateTime,
)

data class BalanceResponse(val person: PersonResponse, val paid: Long, val owed: Long, val net: Long)

/** toPaymentLink: 받는 사람이 등록한 송금 링크 (없으면 null) */
data class TransferResponse(val from: PersonResponse, val to: PersonResponse, val amount: Long, val toPaymentLink: String? = null)

/** 금액은 모두 기준 통화의 최소 단위 */
data class SettlementResponse(
    val baseCurrency: String,
    val totalSpent: Long,
    val balances: List<BalanceResponse>,
    val transfers: List<TransferResponse>,
)

data class ExchangeRateResponse(val from: String, val to: String, val rate: BigDecimal, val date: LocalDate)

/**
 * 정산 API
 * - GET/POST /api/trips/{id}/expenses       지출 목록·기록
 * - DELETE   /api/expenses/{id}             지우기 (기록한 사람·낸 사람·총무)
 * - GET      /api/trips/{id}/settlement     사람별 낸 돈·몫·차액과 송금 목록
 * - GET      /api/exchange-rates?from=&to=  지금 환율 (ECB 기준, 없는 통화는 404)
 */
@RestController
class ExpenseController(
    private val service: ExpenseService,
    private val trips: TripRepository,
    private val users: UserRepository,
) {

    @GetMapping("/api/trips/{tripId}/expenses")
    fun list(user: AuthUser, @PathVariable tripId: Long): List<ExpenseResponse> {
        val expenses = service.list(tripId, user.id)
        val base = trips.findById(tripId)!!.baseCurrency
        val organizer = trips.isOrganizer(tripId, user.id)
        return expenses.map { it.toResponse(base, user.id, organizer) }
    }

    @PostMapping("/api/trips/{tripId}/expenses")
    @ResponseStatus(HttpStatus.CREATED)
    fun create(user: AuthUser, @PathVariable tripId: Long, @Valid @RequestBody req: CreateExpenseRequest): ExpenseResponse {
        val e = service.create(
            tripId, user.id,
            CreateExpenseCommand(req.title, req.amount, req.currency, req.rateToBase, req.payerId, req.participantIds, req.spentAt),
        )
        // 방금 기록한 사람이므로 지울 수 있다(createdBy == me)
        return e.toResponse(trips.findById(tripId)!!.baseCurrency, user.id, organizer = false)
    }

    @DeleteMapping("/api/expenses/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    fun delete(user: AuthUser, @PathVariable id: Long) = service.delete(id, user.id)

    @GetMapping("/api/trips/{tripId}/settlement")
    fun settlement(user: AuthUser, @PathVariable tripId: Long): SettlementResponse {
        val view = service.settlement(tripId, user.id)
        val people = view.members.associate { it.userId to PersonResponse(it.userId, it.nickname, it.avatarUrl) }
        val person = { id: Long -> people[id] ?: PersonResponse(id, "나간 멤버", null) }
        val links = users.paymentLinks(view.result.transfers.map { it.toUserId }.toSet())
        return SettlementResponse(
            baseCurrency = view.baseCurrency,
            totalSpent = view.totalSpent,
            balances = view.result.balances.map { BalanceResponse(person(it.userId), it.paid, it.owed, it.net) },
            transfers = view.result.transfers.map { TransferResponse(person(it.fromUserId), person(it.toUserId), it.amount, links[it.toUserId]) },
        )
    }

    @GetMapping("/api/exchange-rates")
    fun rate(user: AuthUser, @RequestParam from: String, @RequestParam to: String): ExchangeRateResponse =
        service.latestRate(from, to).let { ExchangeRateResponse(it.from, it.to, it.rate, it.date) }
}

private fun Person.toResponse() = PersonResponse(userId, nickname, avatarUrl)

private fun Expense.toResponse(baseCurrency: String, me: Long, organizer: Boolean) = ExpenseResponse(
    id = id,
    title = title,
    amount = amount,
    currency = currency,
    rateToBase = rateToBase,
    amountInBase = Settlement.toBase(amount, currency, rateToBase, baseCurrency),
    payer = payer.toResponse(),
    shares = shares.map { ShareResponse(it.person.toResponse(), it.amount) },
    canDelete = organizer || createdBy == me || payer.userId == me,
    spentAt = spentAt,
)
