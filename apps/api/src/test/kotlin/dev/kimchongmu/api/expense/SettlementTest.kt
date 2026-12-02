package dev.kimchongmu.api.expense

import dev.kimchongmu.api.expense.Settlement.ExpenseInput
import org.junit.jupiter.api.Test
import java.math.BigDecimal
import kotlin.random.Random
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** 정산 계산(순수 함수) 단위 테스트. DB 없이 바로 돈다. */
class SettlementTest {

    @Test
    fun `똑같이 나누면 남는 1원은 앞사람부터 하나씩 더 낸다`() {
        assertEquals(listOf(3334L, 3333L, 3333L), Settlement.splitEqually(10000, 3))
        assertEquals(listOf(5000L, 5000L), Settlement.splitEqually(10000, 2))
    }

    @Test
    fun `통화마다 소수 자릿수를 지켜 기준 통화로 바꾼다`() {
        // HKD 123.45 (12345센트) × 169.37 = 20908.7265원 → 20909원
        assertEquals(20909L, Settlement.toBase(12345, "HKD", BigDecimal("169.37"), "KRW"))
        // 1000엔 × 9.1 = 9100원 (엔은 소수 자리 없음)
        assertEquals(9100L, Settlement.toBase(1000, "JPY", BigDecimal("9.1"), "KRW"))
        // 10000원 → 달러(0.00072) = 7.2달러 = 720센트
        assertEquals(720L, Settlement.toBase(10000, "KRW", BigDecimal("0.00072"), "USD"))
    }

    @Test
    fun `비율대로 나눠도 합은 정확히 원래 금액이다`() {
        val parts = Settlement.distribute(20909, listOf(4115, 4115, 4115))
        assertEquals(20909L, parts.sum())
        assertEquals(listOf(6970L, 6970L, 6969L), parts)
    }

    @Test
    fun `한 명이 다 내면 나머지가 그 사람에게 보낸다`() {
        // 4명이 쓴 40000원을 A(1)가 냄 → B·C·D가 A에게 10000원씩
        val result = Settlement.settle(
            listOf(1, 2, 3, 4),
            listOf(ExpenseInput(1, 40000, "KRW", BigDecimal.ONE, mapOf(1L to 10000L, 2L to 10000L, 3L to 10000L, 4L to 10000L))),
            "KRW",
        )
        assertEquals(40000L, result.totalSpent)
        assertEquals(30000L, result.balances.first { it.userId == 1L }.net)
        assertEquals(3, result.transfers.size)
        assertTrue(result.transfers.all { it.toUserId == 1L && it.amount == 10000L })
    }

    @Test
    fun `서로 낸 돈이 엇갈리면 차액만 보낸다`() {
        // A가 B 몫까지 3만원(각 1.5만), B가 A 몫까지 1만원(각 5천) → B가 A에게 1만원
        val result = Settlement.settle(
            listOf(1, 2),
            listOf(
                ExpenseInput(1, 30000, "KRW", BigDecimal.ONE, mapOf(1L to 15000L, 2L to 15000L)),
                ExpenseInput(2, 10000, "KRW", BigDecimal.ONE, mapOf(1L to 5000L, 2L to 5000L)),
            ),
            "KRW",
        )
        assertEquals(listOf(Settlement.Transfer(2, 1, 10000)), result.transfers)
    }

    @Test
    fun `아무렇게나 섞어도 차액 합은 0이고 송금은 사람 수 - 1번 이하다`() {
        val random = Random(42)
        val currencies = listOf("KRW" to BigDecimal.ONE, "HKD" to BigDecimal("169.37"), "JPY" to BigDecimal("9.1"), "USD" to BigDecimal("1388.5"))
        repeat(200) {
            val members = (1L..random.nextLong(2, 8)).toList()
            val expenses = List(random.nextInt(1, 15)) {
                val (cur, rate) = currencies.random(random)
                val amount = random.nextLong(1, 500_000)
                val people = members.shuffled(random).take(random.nextInt(1, members.size + 1))
                ExpenseInput(members.random(random), amount, cur, rate, people.zip(Settlement.splitEqually(amount, people.size)).toMap())
            }
            val result = Settlement.settle(members, expenses, "KRW")
            assertEquals(0L, result.balances.sumOf { it.net })
            assertTrue(result.transfers.size <= members.size - 1)
            // 송금을 다 하면 모두 0이 된다
            val after = result.balances.associate { it.userId to it.net }.toMutableMap()
            result.transfers.forEach { t ->
                after[t.fromUserId] = after.getValue(t.fromUserId) + t.amount
                after[t.toUserId] = after.getValue(t.toUserId) - t.amount
            }
            assertTrue(after.values.all { it == 0L })
        }
    }
}
