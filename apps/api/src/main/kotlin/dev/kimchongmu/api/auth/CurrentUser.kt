package dev.kimchongmu.api.auth

import jakarta.servlet.http.HttpServletRequest
import org.springframework.core.MethodParameter
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Component
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.support.WebDataBinderFactory
import org.springframework.web.context.request.NativeWebRequest
import org.springframework.web.method.support.HandlerMethodArgumentResolver
import org.springframework.web.method.support.ModelAndViewContainer

const val SESSION_COOKIE = "kc_session"

/** 로그인한 사용자의 id. 컨트롤러 파라미터에 이 타입을 쓰면 "로그인 필요" API가 된다. */
data class AuthUser(val id: Long)

@ResponseStatus(HttpStatus.UNAUTHORIZED)
class UnauthorizedException : RuntimeException("로그인이 필요합니다")

/**
 * 컨트롤러 함수에 `user: AuthUser` 파라미터가 있으면 Spring이 이 클래스를 불러 값을 채운다.
 * 쿠키의 JWT가 없거나 잘못됐으면 401을 돌려준다.
 * → 컨트롤러마다 쿠키를 직접 꺼내 검사하는 코드를 반복하지 않아도 된다.
 */
@Component
class AuthUserArgumentResolver(private val tokens: SessionTokens) : HandlerMethodArgumentResolver {

    override fun supportsParameter(parameter: MethodParameter) = parameter.parameterType == AuthUser::class.java

    override fun resolveArgument(
        parameter: MethodParameter,
        mavContainer: ModelAndViewContainer?,
        webRequest: NativeWebRequest,
        binderFactory: WebDataBinderFactory?,
    ): AuthUser {
        val request = webRequest.getNativeRequest(HttpServletRequest::class.java)
        val token = request?.cookies?.firstOrNull { it.name == SESSION_COOKIE }?.value
            ?: throw UnauthorizedException()
        val userId = tokens.verify(token) ?: throw UnauthorizedException()
        return AuthUser(userId)
    }
}
