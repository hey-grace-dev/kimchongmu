package dev.kimchongmu.api.auth

import org.springframework.boot.context.properties.ConfigurationProperties

/** application.yml의 app.kakao.* 값. 카카오 디벨로퍼스 앱에서 받은 키를 넣는다. */
@ConfigurationProperties(prefix = "app.kakao")
data class KakaoProperties(
    val clientId: String,
    val clientSecret: String,
    val redirectUri: String,
)

/** application.yml의 app.auth.* 값. 로그인 쿠키(JWT) 설정. */
@ConfigurationProperties(prefix = "app.auth")
data class AuthProperties(
    val jwtSecret: String,
    val sessionDays: Long,
    val secureCookie: Boolean,
)
