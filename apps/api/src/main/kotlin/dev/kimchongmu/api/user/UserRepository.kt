package dev.kimchongmu.api.user

import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Repository

/** demo: 로그인 없이 둘러보기로 만든 사용자 (하루 뒤 지워진다. demo/Demo.kt) */
data class User(
    val id: Long,
    val nickname: String,
    val avatarUrl: String?,
    val demo: Boolean = false,
    /** 내 송금 링크 (user/PaymentLink.kt) */
    val paymentLink: String? = null,
)

@Repository
class UserRepository(private val jdbc: JdbcTemplate) {

    /**
     * 카카오 ID로 사용자를 찾고, 없으면 만든다(upsert).
     * 다시 로그인하면 카카오에서 바뀐 닉네임·사진을 반영한다.
     * kakao_id가 UNIQUE라서 동시에 두 번 로그인해도 사용자가 둘로 생기지 않는다.
     */
    fun upsertByKakaoId(kakaoId: String, nickname: String, avatarUrl: String?): User =
        jdbc.queryForObject(
            """
            INSERT INTO users (kakao_id, nickname, avatar_url) VALUES (?, ?, ?)
            ON CONFLICT (kakao_id) DO UPDATE SET nickname = EXCLUDED.nickname, avatar_url = EXCLUDED.avatar_url
            RETURNING id, nickname, avatar_url
            """.trimIndent(),
            { rs, _ -> User(rs.getLong("id"), rs.getString("nickname"), rs.getString("avatar_url")) },
            kakaoId, nickname, avatarUrl,
        )!!

    fun findById(id: Long): User? =
        jdbc.query(
            "SELECT id, nickname, avatar_url, kakao_id LIKE 'demo:%' AS demo, payment_link FROM users WHERE id = ?",
            { rs, _ ->
                User(rs.getLong("id"), rs.getString("nickname"), rs.getString("avatar_url"), rs.getBoolean("demo"), rs.getString("payment_link"))
            },
            id,
        ).firstOrNull()

    fun updatePaymentLink(id: Long, link: String?) {
        jdbc.update("UPDATE users SET payment_link = ? WHERE id = ?", link, id)
    }

    /** 여러 사람의 송금 링크 (정산 화면용). 링크가 없는 사람은 빠진다 */
    fun paymentLinks(ids: Collection<Long>): Map<Long, String> {
        if (ids.isEmpty()) return emptyMap()
        val marks = ids.joinToString(",") { "?" }
        return jdbc.query(
            "SELECT id, payment_link FROM users WHERE payment_link IS NOT NULL AND id IN ($marks)",
            { rs, _ -> rs.getLong("id") to rs.getString("payment_link") },
            *ids.toTypedArray(),
        ).toMap()
    }
}
