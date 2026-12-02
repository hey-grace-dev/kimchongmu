package dev.kimchongmu.api.expense

import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.core.RowMapper
import org.springframework.stereotype.Repository
import java.math.BigDecimal
import java.time.OffsetDateTime

data class Person(val userId: Long, val nickname: String, val avatarUrl: String?)

data class Share(val person: Person, val amount: Long)

data class Expense(
    val id: Long,
    val tripId: Long,
    val title: String,
    val amount: Long,
    val currency: String,
    val rateToBase: BigDecimal,
    val payer: Person,
    val createdBy: Long?,
    val spentAt: OffsetDateTime,
    val shares: List<Share>,
)

/** expenses, expense_shares 테이블. 목록은 지출 1번 + 몫 1번, 쿼리 2번으로 읽는다(N+1 방지) */
@Repository
class ExpenseRepository(private val jdbc: JdbcTemplate) {

    private data class Row(
        val id: Long, val tripId: Long, val title: String, val amount: Long, val currency: String,
        val rate: BigDecimal, val payer: Person, val createdBy: Long?, val spentAt: OffsetDateTime,
    )

    private val rowMapper = RowMapper { rs, _ ->
        Row(
            id = rs.getLong("id"),
            tripId = rs.getLong("trip_id"),
            title = rs.getString("title"),
            amount = rs.getLong("amount"),
            currency = rs.getString("currency").trim(),
            rate = rs.getBigDecimal("rate_to_base"),
            payer = Person(rs.getLong("payer_id"), rs.getString("payer_nickname"), rs.getString("payer_avatar")),
            createdBy = (rs.getObject("created_by") as Number?)?.toLong(),
            spentAt = rs.getObject("spent_at", OffsetDateTime::class.java),
        )
    }

    private val select = """
        SELECT e.*, u.nickname AS payer_nickname, u.avatar_url AS payer_avatar
        FROM expenses e JOIN users u ON u.id = e.payer_id
    """.trimIndent()

    fun insert(
        tripId: Long, title: String, amount: Long, currency: String, rate: BigDecimal,
        payerId: Long, createdBy: Long, spentAt: OffsetDateTime?, shares: Map<Long, Long>,
    ): Long {
        val id = jdbc.queryForObject(
            """
            INSERT INTO expenses (trip_id, title, amount, currency, rate_to_base, payer_id, created_by, spent_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, COALESCE(?, now())) RETURNING id
            """.trimIndent(),
            Long::class.java,
            tripId, title, amount, currency, rate, payerId, createdBy, spentAt,
        )!!
        jdbc.batchUpdate(
            "INSERT INTO expense_shares (expense_id, user_id, share_amount) VALUES (?, ?, ?)",
            shares.map { (userId, share) -> arrayOf<Any>(id, userId, share) },
        )
        return id
    }

    fun delete(id: Long) {
        jdbc.update("DELETE FROM expenses WHERE id = ?", id) // 몫(expense_shares)은 ON DELETE CASCADE
    }

    fun findById(id: Long): Expense? = load("$select WHERE e.id = ?", id).firstOrNull()

    /** 최근에 쓴 것이 위로 */
    fun listForTrip(tripId: Long): List<Expense> = load("$select WHERE e.trip_id = ? ORDER BY e.spent_at DESC, e.id DESC", tripId)

    private fun load(sql: String, param: Long): List<Expense> {
        val rows = jdbc.query(sql, rowMapper, param)
        if (rows.isEmpty()) return emptyList()
        val ids = rows.map { it.id }
        val shares = jdbc.query(
            """
            SELECT s.expense_id, s.share_amount, u.id, u.nickname, u.avatar_url
            FROM expense_shares s JOIN users u ON u.id = s.user_id
            WHERE s.expense_id = ANY(CAST(? AS bigint[])) ORDER BY s.expense_id, u.id
            """.trimIndent(),
            { rs, _ -> rs.getLong("expense_id") to Share(Person(rs.getLong("id"), rs.getString("nickname"), rs.getString("avatar_url")), rs.getLong("share_amount")) },
            // id 목록을 PostgreSQL 배열 글자("{1,2,3}")로 넘긴다. 숫자(Long)만 들어가므로 SQL 주입 걱정이 없다
            ids.joinToString(",", "{", "}"),
        ).groupBy({ it.first }, { it.second })
        return rows.map { r ->
            Expense(r.id, r.tripId, r.title, r.amount, r.currency, r.rate, r.payer, r.createdBy, r.spentAt, shares[r.id].orEmpty())
        }
    }
}
