package dev.kimchongmu.api.push

import nl.martijndwars.webpush.Notification
import nl.martijndwars.webpush.PushService
import org.bouncycastle.jce.provider.BouncyCastleProvider
import org.slf4j.LoggerFactory
import org.springframework.boot.context.properties.ConfigurationProperties
import org.springframework.stereotype.Component
import java.security.Security

/**
 * application.yml의 app.push.* 값
 * - VAPID 키: 브라우저 회사의 푸시 서버에 "이 알림은 김총무 서버가 보낸 것"이라고 서명하는 키 쌍.
 *   공개키는 브라우저가 구독할 때 쓰고(공개해도 됨), 비밀키는 서버에만 둔다.
 * - cronToken: 아침 알림을 깨우는 요청(GitHub Actions)이 진짜인지 확인하는 비밀 값.
 */
@ConfigurationProperties(prefix = "app.push")
data class PushProperties(
    val vapidPublicKey: String = "",
    val vapidPrivateKey: String = "",
    val subject: String = "mailto:noreply@kimchongmu.app",
    val cronToken: String = "",
)

/** 알림을 받을 기기 하나 (브라우저가 구독할 때 준 값) */
data class PushTarget(val endpoint: String, val p256dh: String, val auth: String)

enum class PushResult {
    SENT,

    /** 구독이 사라짐(사용자가 알림을 끄거나 앱을 지움). 저장해 둔 구독을 지워야 한다 */
    GONE,
    FAILED,
}

/** 실제 전송. 테스트에서는 가짜로 바꾼다 (진짜 구글·애플 서버로 보내지 않게) */
interface PushSender {
    val enabled: Boolean
    fun send(target: PushTarget, payload: String): PushResult
}

@Component
class WebPushSender(private val props: PushProperties) : PushSender {
    private val log = LoggerFactory.getLogger(javaClass)

    override val enabled = props.vapidPublicKey.isNotBlank() && props.vapidPrivateKey.isNotBlank()

    private val service: PushService? by lazy {
        if (!enabled) return@lazy null
        // 브라우저가 요구하는 타원곡선 암호(P-256)를 처리하는 라이브러리를 등록한다
        if (Security.getProvider(BouncyCastleProvider.PROVIDER_NAME) == null) Security.addProvider(BouncyCastleProvider())
        PushService(props.vapidPublicKey, props.vapidPrivateKey, props.subject)
    }

    override fun send(target: PushTarget, payload: String): PushResult {
        val push = service ?: return PushResult.FAILED
        return try {
            val status = push.send(Notification(target.endpoint, target.p256dh, target.auth, payload)).statusLine.statusCode
            when (status) {
                in 200..299 -> PushResult.SENT
                404, 410 -> PushResult.GONE
                else -> {
                    // 주소 전체는 기기별 식별값이라 로그에는 호스트만 남긴다
                    log.warn("푸시 전송 실패: HTTP {} ({})", status, java.net.URI(target.endpoint).host)
                    PushResult.FAILED
                }
            }
        } catch (e: Exception) {
            log.warn("푸시 전송 오류", e)
            PushResult.FAILED
        }
    }
}
