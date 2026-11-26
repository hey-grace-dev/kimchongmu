package dev.kimchongmu.api.config

import dev.kimchongmu.api.auth.AuthUserArgumentResolver
import org.springframework.beans.factory.annotation.Value
import org.springframework.web.method.support.HandlerMethodArgumentResolver
import org.springframework.context.annotation.Configuration
import org.springframework.web.servlet.config.annotation.CorsRegistry
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer

@Configuration
class WebConfig(
    @Value("\${app.web-origins}") private val webOrigins: List<String>,
    private val authUserArgumentResolver: AuthUserArgumentResolver,
) : WebMvcConfigurer {
    // 컨트롤러의 `user: AuthUser` 파라미터를 로그인 쿠키에서 채우도록 등록
    override fun addArgumentResolvers(resolvers: MutableList<HandlerMethodArgumentResolver>) {
        resolvers.add(authUserArgumentResolver)
    }

    override fun addCorsMappings(registry: CorsRegistry) {
        registry.addMapping("/api/**")
            .allowedOrigins(*webOrigins.toTypedArray())
            .allowedMethods("GET", "POST", "PUT", "PATCH", "DELETE")
            .allowCredentials(true)
    }
}
