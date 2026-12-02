package dev.kimchongmu.api.expense

import java.math.BigDecimal
import java.math.RoundingMode
import java.util.Currency

/**
 * 정산 계산. DB·스프링과 상관없는 순수 함수라 단위 테스트하기 쉽다.
 *
 * 금액은 모두 "통화의 최소 단위 정수"(원, 센트, 엔)로 다룬다. 소수(Double)는 0.1 + 0.2 ≠ 0.3 같은 오차가 생긴다.
 * 나눌 때 남는 1원·1센트는 "가장 큰 나머지" 방식으로 앞사람부터 하나씩 더 준다 → 합이 언제나 원래 금액과 정확히 같다.
 */
object Settlement {

    /** 통화의 소수 자릿수: KRW 0, JPY 0, HKD 2, USD 2 … (ISO 4217) */
    fun digits(currency: String): Int = Currency.getInstance(currency).defaultFractionDigits.coerceAtLeast(0)

    /** 금액을 n명에게 똑같이 나눈다. 10000원을 3명 → [3334, 3333, 3333] */
    fun splitEqually(amount: Long, people: Int): List<Long> {
        require(people > 0)
        val base = amount / people
        val extra = (amount % people).toInt()
        return List(people) { i -> base + if (i < extra) 1 else 0 }
    }

    /**
     * total을 weights 비율대로 나눈다(합이 정확히 total). 가장 큰 나머지 방식.
     * 지출 통화로 나눈 몫을 기준 통화로 바꿀 때 쓴다.
     */
    fun distribute(total: Long, weights: List<Long>): List<Long> {
        val sum = weights.sum()
        require(sum > 0)
        val exact = weights.map { BigDecimal(total).multiply(BigDecimal(it)).divide(BigDecimal(sum), 10, RoundingMode.FLOOR) }
        val floors = exact.map { it.setScale(0, RoundingMode.FLOOR).toLong() }
        var left = total - floors.sum()
        val order = exact.indices.sortedByDescending { exact[it] - BigDecimal(floors[it]) }
        val result = floors.toMutableList()
        for (i in order) {
            if (left <= 0) break
            result[i] += 1
            left--
        }
        return result
    }

    /** 지출 통화 최소 단위 금액 → 기준 통화 최소 단위 금액 (반올림) */
    fun toBase(amount: Long, currency: String, rate: BigDecimal, baseCurrency: String): Long =
        BigDecimal(amount)
            .movePointLeft(digits(currency))
            .multiply(rate)
            .movePointRight(digits(baseCurrency))
            .setScale(0, RoundingMode.HALF_UP)
            .toLong()

    data class ExpenseInput(
        val payerId: Long,
        val amount: Long,
        val currency: String,
        val rateToBase: BigDecimal,
        /** 사람별 몫(지출 통화 최소 단위). 합은 amount */
        val shares: Map<Long, Long>,
    )

    data class Balance(val userId: Long, val paid: Long, val owed: Long) {
        /** 받을 돈(+) / 낼 돈(-) */
        val net: Long get() = paid - owed
    }

    data class Transfer(val fromUserId: Long, val toUserId: Long, val amount: Long)

    data class Result(val totalSpent: Long, val balances: List<Balance>, val transfers: List<Transfer>)

    /**
     * 기준 통화로 바꿔 사람마다 "낸 돈 − 자기 몫"을 구하고, 송금 목록을 만든다.
     * 지출마다 기준 통화 총액을 먼저 정하고 그 총액을 몫 비율로 나누므로, 모든 사람의 net 합은 정확히 0이다.
     */
    fun settle(memberIds: List<Long>, expenses: List<ExpenseInput>, baseCurrency: String): Result {
        val paid = memberIds.associateWith { 0L }.toMutableMap()
        val owed = memberIds.associateWith { 0L }.toMutableMap()
        var total = 0L
        for (e in expenses) {
            val totalBase = toBase(e.amount, e.currency, e.rateToBase, baseCurrency)
            total += totalBase
            paid.merge(e.payerId, totalBase, Long::plus)
            val ids = e.shares.keys.toList()
            distribute(totalBase, ids.map { e.shares.getValue(it) }).forEachIndexed { i, v -> owed.merge(ids[i], v, Long::plus) }
        }
        val balances = (memberIds + paid.keys + owed.keys).distinct().map { Balance(it, paid[it] ?: 0, owed[it] ?: 0) }
        return Result(total, balances, transfers(balances))
    }

    /**
     * 송금 목록: 가장 많이 받을 사람과 가장 많이 낼 사람을 계속 짝지어 갚는다.
     * 한 번 짝지을 때마다 적어도 한 사람의 잔액이 0이 되므로 송금은 최대 (사람 수 − 1)번이다.
     * (송금 횟수를 "절대 최소"로 만드는 문제는 어렵지만(NP-hard), 친구 여행 인원에서는 이 방식이 거의 항상 최소다)
     */
    fun transfers(balances: List<Balance>): List<Transfer> {
        val creditors = balances.filter { it.net > 0 }.map { it.userId to it.net }.toMutableList()
        val debtors = balances.filter { it.net < 0 }.map { it.userId to -it.net }.toMutableList()
        val result = mutableListOf<Transfer>()
        while (creditors.isNotEmpty() && debtors.isNotEmpty()) {
            creditors.sortByDescending { it.second }
            debtors.sortByDescending { it.second }
            val (to, credit) = creditors[0]
            val (from, debt) = debtors[0]
            val amount = minOf(credit, debt)
            result += Transfer(from, to, amount)
            if (credit == amount) creditors.removeAt(0) else creditors[0] = to to credit - amount
            if (debt == amount) debtors.removeAt(0) else debtors[0] = from to debt - amount
        }
        return result
    }
}
