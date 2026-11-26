package dev.kimchongmu.api.auth

import com.fasterxml.jackson.annotation.JsonIgnoreProperties
import com.fasterxml.jackson.annotation.JsonProperty
import org.springframework.http.MediaType
import org.springframework.stereotype.Component
import org.springframework.util.LinkedMultiValueMap
import org.springframework.web.client.RestClient
import org.springframework.web.client.body
import org.springframework.web.util.UriComponentsBuilder

/** 카카오에서 받아온 사용자 정보 중 우리가 쓰는 것만. */
data class KakaoProfile(val kakaoId: String, val nickname: String?, val avatarUrl: String?)

/**
 * 카카오와 통신하는 부분을 인터페이스로 분리했다.
 * 테스트에서는 진짜 카카오 대신 가짜 구현을 끼워 넣어 로그인 흐름 전체를 검증한다.
 */
interface KakaoClient {
    /** 사용자를 보낼 카카오 로그인 화면 주소 */
    fun authorizeUrl(state: String): String

    /** 카카오가 콜백으로 준 인가 코드(code)를 사용자 정보로 바꾼다. */
    fun fetchProfile(code: String): KakaoProfile
}

@Component
class KakaoHttpClient(
    private val props: KakaoProperties,
    restClientBuilder: RestClient.Builder,
) : KakaoClient {

    private val http = restClientBuilder.build()

    override fun authorizeUrl(state: String): String =
        UriComponentsBuilder.fromUriString("https://kauth.kakao.com/oauth/authorize")
            .queryParam("response_type", "code")
            .queryParam("client_id", props.clientId)
            .queryParam("redirect_uri", props.redirectUri)
            .queryParam("state", state)
            .encode()
            .toUriString()

    override fun fetchProfile(code: String): KakaoProfile {
        // 1) 인가 코드 → 액세스 토큰 (서버끼리 통신이라 client_secret을 같이 보낸다)
        val form = LinkedMultiValueMap<String, String>().apply {
            add("grant_type", "authorization_code")
            add("client_id", props.clientId)
            add("redirect_uri", props.redirectUri)
            add("code", code)
            if (props.clientSecret.isNotBlank()) add("client_secret", props.clientSecret)
        }
        val token = http.post()
            .uri("https://kauth.kakao.com/oauth/token")
            .contentType(MediaType.APPLICATION_FORM_URLENCODED)
            .body(form)
            .retrieve()
            .body<TokenResponse>()
            ?: error("카카오 토큰 응답이 비어 있음")

        // 2) 액세스 토큰 → 사용자 정보. 토큰은 여기서만 쓰고 저장하지 않는다.
        val me = http.get()
            .uri("https://kapi.kakao.com/v2/user/me")
            .header("Authorization", "Bearer ${token.accessToken}")
            .retrieve()
            .body<UserMeResponse>()
            ?: error("카카오 사용자 정보 응답이 비어 있음")

        val profile = me.kakaoAccount?.profile
        return KakaoProfile(
            kakaoId = me.id.toString(),
            nickname = profile?.nickname,
            avatarUrl = profile?.profileImageUrl,
        )
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    private data class TokenResponse(@JsonProperty("access_token") val accessToken: String)

    @JsonIgnoreProperties(ignoreUnknown = true)
    private data class UserMeResponse(
        val id: Long,
        @JsonProperty("kakao_account") val kakaoAccount: KakaoAccount?,
    )

    @JsonIgnoreProperties(ignoreUnknown = true)
    private data class KakaoAccount(val profile: Profile?)

    @JsonIgnoreProperties(ignoreUnknown = true)
    private data class Profile(
        val nickname: String?,
        @JsonProperty("profile_image_url") val profileImageUrl: String?,
    )
}
