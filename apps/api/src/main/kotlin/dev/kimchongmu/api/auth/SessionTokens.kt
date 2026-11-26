package dev.kimchongmu.api.auth

import io.jsonwebtoken.JwtException
import io.jsonwebtoken.Jwts
import io.jsonwebtoken.security.Keys
import org.springframework.stereotype.Component
import java.time.Clock
import java.time.Duration
import java.util.Date

/**
 * 로그인 상태를 담는 JWT를 만들고 검사한다.
 * 토큰 안에는 사용자 id만 넣고, 서버 비밀키로 서명해서 위조하면 검증에서 걸리게 한다.
 * 서버가 세션을 따로 저장하지 않아도 되므로 서버가 여러 대여도 그대로 동작한다.
 */
@Component
class SessionTokens(private val props: AuthProperties, private val clock: Clock = Clock.systemUTC()) {

    private val key = run {
        val bytes = props.jwtSecret.toByteArray()
        require(bytes.size >= 32) { "app.auth.jwt-secret(JWT_SECRET)은 32바이트 이상이어야 합니다" }
        Keys.hmacShaKeyFor(bytes)
    }

    val maxAge: Duration get() = Duration.ofDays(props.sessionDays)

    fun issue(userId: Long): String {
        val now = clock.instant()
        return Jwts.builder()
            .subject(userId.toString())
            .issuedAt(Date.from(now))
            .expiration(Date.from(now.plus(maxAge)))
            .signWith(key)
            .compact()
    }

    /** 서명이 맞고 만료되지 않았으면 사용자 id, 아니면 null */
    fun verify(token: String): Long? =
        try {
            Jwts.parser().verifyWith(key).clock { Date.from(clock.instant()) }.build()
                .parseSignedClaims(token).payload.subject.toLongOrNull()
        } catch (e: JwtException) {
            null
        } catch (e: IllegalArgumentException) {
            null
        }
}
