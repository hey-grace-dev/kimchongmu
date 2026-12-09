package dev.kimchongmu.api.user

import dev.kimchongmu.api.auth.AuthUser
import dev.kimchongmu.api.common.BadRequestException
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RestController
import java.net.URI

data class PaymentLinkRequest(val link: String?)
data class PaymentLinkResponse(val link: String?)

/**
 * 내 송금 링크. 정산 화면에서 나에게 보낼 사람이 "송금하기"를 누르면 이 링크가 열린다.
 *
 * 받는 링크는 토스(toss.me)와 카카오페이 송금 코드(qr.kakaopay.com)만:
 * 아무 주소나 받으면 다른 멤버를 피싱 사이트로 보내는 데 쓰일 수 있다.
 */
object PaymentLinks {
    private val ALLOWED_HOSTS = setOf("toss.me", "qr.kakaopay.com")

    /** 앞뒤 공백·https:// 없음 정도는 고쳐 주고, 허용하지 않는 주소면 null */
    fun normalize(raw: String): String? {
        val text = raw.trim()
        if (text.isEmpty() || text.length > 200 || text.any { it.isWhitespace() }) return null
        val withScheme = if (text.startsWith("https://")) text else if (text.contains("://")) return null else "https://$text"
        val uri = runCatching { URI(withScheme) }.getOrNull() ?: return null
        val host = uri.host?.lowercase() ?: return null
        if (host !in ALLOWED_HOSTS || uri.userInfo != null || uri.port != -1) return null
        val path = uri.rawPath.orEmpty().trimEnd('/')
        if (path.length < 2) return null // 아이디·코드 없이 사이트 주소만
        return "https://$host$path"
    }
}

@RestController
class PaymentLinkController(private val users: UserRepository) {

    /** 등록·바꾸기. link가 비어 있으면 지운다 */
    @PutMapping("/api/me/payment-link")
    fun update(user: AuthUser, @RequestBody body: PaymentLinkRequest): PaymentLinkResponse {
        val raw = body.link?.takeIf { it.isNotBlank() }
        val link = raw?.let { PaymentLinks.normalize(it) ?: throw BadRequestException("토스(toss.me)나 카카오페이 송금 링크만 넣을 수 있어요") }
        users.updatePaymentLink(user.id, link)
        return PaymentLinkResponse(link)
    }
}
