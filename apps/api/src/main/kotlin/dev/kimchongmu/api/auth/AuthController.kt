package dev.kimchongmu.api.auth

import dev.kimchongmu.api.user.UserRepository
import org.slf4j.LoggerFactory
import org.springframework.beans.factory.annotation.Value
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseCookie
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.CookieValue
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import java.net.URI
import java.security.SecureRandom
import java.time.Duration
import java.util.Base64

/** demo: 로그인 없이 둘러보는 중 (화면이 "둘러보는 중" 안내를 띄운다) */
data class MeResponse(
    val id: Long,
    val nickname: String,
    val avatarUrl: String?,
    val demo: Boolean = false,
    /** 내 송금 링크 (정산 화면에서 등록) */
    val paymentLink: String? = null,
)

/** 로그인 여부 확인용. 로그인 안 했으면 user가 null (401이 아니라 200) */
data class SessionResponse(val user: MeResponse?)

/**
 * 카카오 로그인 흐름
 * 1. 웹의 "카카오로 시작하기" → GET /api/auth/kakao/login
 *    : state(임의 문자열)를 쿠키에 저장하고 카카오 로그인 화면으로 보낸다.
 * 2. 사용자가 카카오에서 동의 → 카카오가 GET /api/auth/kakao/callback?code=...&state=... 로 돌려보낸다.
 *    : state가 쿠키 값과 같은지 확인(다른 사이트가 로그인을 위조하는 CSRF 방지)
 *    : code로 카카오 사용자 정보를 받아 users에 저장하고, 로그인 쿠키(JWT)를 심는다.
 * 3. 웹으로 돌려보낸다. 이후 웹은 GET /api/me 로 "지금 누구인지"를 확인한다.
 */
@RestController
@RequestMapping("/api")
class AuthController(
    private val kakao: KakaoClient,
    private val users: UserRepository,
    private val tokens: SessionTokens,
    private val authProps: AuthProperties,
    @Value("\${app.web-base-url}") webBaseUrl: String,
) {
    // 환경 변수에 "https://…vercel.app/"처럼 끝 슬래시가 붙어 있어도 "//login"이 되지 않게 뗀다
    private val webBaseUrl = webBaseUrl.trimEnd('/')
    private val log = LoggerFactory.getLogger(javaClass)
    private val random = SecureRandom()

    @GetMapping("/auth/kakao/login")
    fun login(@RequestParam(required = false) next: String?): ResponseEntity<Void> {
        val state = randomToken()
        return ResponseEntity.status(HttpStatus.FOUND)
            .location(URI.create(kakao.authorizeUrl(state)))
            .header(HttpHeaders.SET_COOKIE, tempCookie(STATE_COOKIE, state).toString())
            // 로그인 후 돌아갈 화면(예: 초대 링크). 안전한 경로만 저장한다.
            .header(HttpHeaders.SET_COOKIE, tempCookie(NEXT_COOKIE, safeNextPath(next)).toString())
            .build()
    }

    @GetMapping("/auth/kakao/callback")
    fun callback(
        @RequestParam(required = false) code: String?,
        @RequestParam(required = false) state: String?,
        @RequestParam(required = false) error: String?,
        @CookieValue(STATE_COOKIE, required = false) savedState: String?,
        @CookieValue(NEXT_COOKIE, required = false) savedNext: String?,
    ): ResponseEntity<Void> {
        // 사용자가 카카오 화면에서 "취소"를 누르면 error=access_denied 로 돌아온다
        if (error != null || code == null) return redirectToWeb("/login?error=cancelled")
        if (state == null || savedState == null || state != savedState) return redirectToWeb("/login?error=state")

        val profile = try {
            kakao.fetchProfile(code)
        } catch (e: Exception) {
            log.warn("카카오 로그인 실패", e)
            return redirectToWeb("/login?error=kakao")
        }

        val user = users.upsertByKakaoId(
            kakaoId = profile.kakaoId,
            nickname = profile.nickname?.trim()?.take(50)?.ifBlank { null } ?: "여행자",
            avatarUrl = profile.avatarUrl,
        )

        return ResponseEntity.status(HttpStatus.FOUND)
            .location(URI.create(webBaseUrl + safeNextPath(savedNext)))
            .header(HttpHeaders.SET_COOKIE, sessionCookie(tokens.issue(user.id), tokens.maxAge).toString())
            .header(HttpHeaders.SET_COOKIE, tempCookie(STATE_COOKIE, "", Duration.ZERO).toString())
            .header(HttpHeaders.SET_COOKIE, tempCookie(NEXT_COOKIE, "", Duration.ZERO).toString())
            .build()
    }

    /** 지금 로그인한 사람. 로그인 안 했으면 401 */
    @GetMapping("/me")
    fun me(user: AuthUser): MeResponse {
        // 토큰은 유효하지만 사용자가 지워진 경우도 로그인 안 한 것으로 본다
        val found = users.findById(user.id) ?: throw UnauthorizedException()
        return MeResponse(found.id, found.nickname, found.avatarUrl, found.demo, found.paymentLink)
    }

    /**
     * "지금 로그인했나?"만 궁금할 때 쓴다 (첫 화면 등).
     * /api/me는 로그인 안 했으면 401인데, 로그인 안 한 방문자가 흔한 화면에서는 그게 매번 오류로 기록된다.
     */
    @GetMapping("/auth/session")
    fun session(@CookieValue(SESSION_COOKIE, required = false) token: String?): SessionResponse {
        val user = token?.let(tokens::verify)?.let(users::findById)
        return SessionResponse(user?.let { MeResponse(it.id, it.nickname, it.avatarUrl, it.demo, it.paymentLink) })
    }

    @PostMapping("/auth/logout")
    fun logout(): ResponseEntity<Void> =
        ResponseEntity.noContent()
            .header(HttpHeaders.SET_COOKIE, sessionCookie("", Duration.ZERO).toString())
            .build()

    private fun redirectToWeb(path: String): ResponseEntity<Void> =
        ResponseEntity.status(HttpStatus.FOUND).location(URI.create(webBaseUrl + path)).build()

    /**
     * 로그인 쿠키
     * - HttpOnly: 자바스크립트가 읽을 수 없어 XSS로 토큰을 훔쳐가기 어렵다
     * - SameSite=Lax: 다른 사이트에서 몰래 보내는 POST 요청에는 쿠키가 붙지 않는다
     * - Secure: 운영(https)에서만 켠다
     */
    private fun sessionCookie(value: String, maxAge: Duration) =
        ResponseCookie.from(SESSION_COOKIE, value)
            .httpOnly(true)
            .secure(authProps.secureCookie)
            .sameSite("Lax")
            .path("/")
            .maxAge(maxAge)
            .build()

    /** 로그인 과정에서만 잠깐 쓰는 쿠키(state, next). 10분 뒤 사라진다. */
    private fun tempCookie(name: String, value: String, maxAge: Duration = Duration.ofMinutes(10)) =
        ResponseCookie.from(name, value)
            .httpOnly(true)
            .secure(authProps.secureCookie)
            .sameSite("Lax")
            .path("/api/auth/kakao")
            .maxAge(maxAge)
            .build()

    private fun randomToken(): String {
        val bytes = ByteArray(24).also(random::nextBytes)
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes)
    }

    companion object {
        const val STATE_COOKIE = "kc_oauth_state"
        const val NEXT_COOKIE = "kc_oauth_next"

        /**
         * 로그인 후 이동할 경로는 우리 사이트 안의 경로(/로 시작)만 허용한다.
         * "//evil.com" 이나 "https://evil.com" 같은 값으로 다른 사이트로 보내는 공격(오픈 리다이렉트)을 막는다.
         */
        fun safeNextPath(next: String?): String =
            if (next != null && next.startsWith("/") && !next.startsWith("//") && !next.contains('\\')) next else "/"
    }
}
