package dev.kimchongmu.api.auth

import dev.kimchongmu.api.common.BadRequestException
import dev.kimchongmu.api.user.UserRepository
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty
import org.springframework.http.HttpHeaders
import org.springframework.http.ResponseCookie
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController

/**
 * 테스트 전용 로그인: 카카오를 거치지 않고 이름만으로 로그인한다.
 * 자동 화면 테스트(Playwright)와 로컬 확인에 쓴다. 로봇이 카카오 로그인 화면을 통과할 수는 없어서다.
 *
 * 안전장치
 * - TEST_LOGIN=true 일 때만 이 컨트롤러가 만들어진다(기본은 꺼짐 → 주소 자체가 없다).
 * - 운영 설정(SECURE_COOKIE=true)과 함께 켜면 서버가 아예 시작하지 않는다.
 * - 테스트 사용자는 kakao_id가 "test:"로 시작해 실제 카카오 사용자와 섞이지 않는다.
 */
@RestController
@ConditionalOnProperty("app.auth.test-login", havingValue = "true")
class TestLoginController(
    private val users: UserRepository,
    private val tokens: SessionTokens,
    authProps: AuthProperties,
) {
    init {
        check(!authProps.secureCookie) { "테스트 로그인(TEST_LOGIN)은 운영 환경(SECURE_COOKIE=true)에서 켤 수 없습니다" }
    }

    @PostMapping("/api/auth/test-login")
    fun login(@RequestParam name: String): ResponseEntity<MeResponse> {
        if (!NAME.matches(name)) throw BadRequestException("이름은 한글·영문·숫자 1~20자")
        val user = users.upsertByKakaoId("test:$name", name, null)
        val cookie = ResponseCookie.from(SESSION_COOKIE, tokens.issue(user.id))
            .httpOnly(true).sameSite("Lax").path("/").maxAge(tokens.maxAge).build()
        return ResponseEntity.ok()
            .header(HttpHeaders.SET_COOKIE, cookie.toString())
            .body(MeResponse(user.id, user.nickname, null))
    }

    companion object {
        private val NAME = Regex("^[A-Za-z0-9가-힣]{1,20}$")
    }
}
