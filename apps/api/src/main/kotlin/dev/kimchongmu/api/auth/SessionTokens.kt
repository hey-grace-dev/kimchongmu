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
        // 운영(https, secureCookie=true)에서 깃허브에 공개된 로컬용 기본값을 쓰면 누구나 로그인 토큰을 위조할 수 있다.
        // 그런 설정으로는 아예 서버가 켜지지 않게 막는다.
        require(!(props.secureCookie && props.jwtSecret == LOCAL_DEV_SECRET)) {
            "운영 환경에서는 JWT_SECRET 환경 변수를 꼭 설정해야 합니다"
        }
        Keys.hmacShaKeyFor(bytes)
    }

    val maxAge: Duration get() = Duration.ofDays(props.sessionDays)

    /** ttl: 토큰이 유효한 기간. 보통은 로그인 유지 기간(maxAge), 둘러보기는 하루 */
    fun issue(userId: Long, ttl: Duration = maxAge): String {
        val now = clock.instant()
        return Jwts.builder()
            .subject(userId.toString())
            .issuedAt(Date.from(now))
            .expiration(Date.from(now.plus(ttl)))
            .signWith(key)
            .compact()
    }

    companion object {
        /** application.yml의 jwt-secret 기본값과 같아야 한다 */
        const val LOCAL_DEV_SECRET = "local-dev-only-secret-change-me-0123456789"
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
