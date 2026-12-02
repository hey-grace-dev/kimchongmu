package dev.kimchongmu.api.push

import com.fasterxml.jackson.databind.ObjectMapper
import dev.kimchongmu.api.common.BadRequestException
import org.springframework.stereotype.Service
import java.net.URI
import java.util.Base64

/** 알림 한 건. url은 알림을 눌렀을 때 열 화면 */
data class PushMessage(val title: String, val body: String, val url: String, val tag: String? = null)

class PushDisabledException : RuntimeException("알림 기능이 꺼져 있어요")

/**
 * 웹 푸시 알림
 * - 구독 = "이 기기로 알림을 보내도 돼요". 브라우저가 기기별 푸시 서버 주소와 암호화 키를 준다.
 * - 서버는 그 주소로 암호화된 알림을 보낸다. 구독이 사라졌다는 답(404·410)이 오면 지운다.
 *
 * 보안: 구독 주소는 사용자가 보내는 값이라 아무 주소나 받으면, 우리 서버가 그 주소로 요청을 보내게 된다
 * (내부망 주소 등으로 서버를 악용하는 SSRF). 그래서 브라우저 회사의 공식 푸시 서버 주소만 받는다.
 */
@Service
class PushService(
    private val repo: PushRepository,
    private val sender: PushSender,
    private val props: PushProperties,
    private val json: ObjectMapper,
) {
    val enabled get() = sender.enabled
    val publicKey get() = props.vapidPublicKey

    fun subscribe(userId: Long, target: PushTarget) {
        if (!enabled) throw PushDisabledException()
        validate(target)
        repo.save(userId, target)
    }

    fun unsubscribe(userId: Long, endpoint: String) = repo.delete(userId, endpoint)

    fun isSubscribed(userId: Long, endpoint: String) = repo.isSubscribed(userId, endpoint)

    /** 그 사람의 모든 기기로 보낸다. 보낸 기기 수를 돌려준다 */
    fun notify(userId: Long, message: PushMessage): Int {
        if (!enabled) return 0
        val payload = json.writeValueAsString(message)
        return repo.targetsOf(userId).count { target ->
            when (sender.send(target, payload)) {
                PushResult.SENT -> true
                PushResult.GONE -> false.also { repo.deleteEndpoint(target.endpoint) }
                PushResult.FAILED -> false
            }
        }
    }

    /** 같은 알림(dedupeKey)은 한 번만. 처음이면 보내고 true */
    fun notifyOnce(userId: Long, dedupeKey: String, message: PushMessage): Boolean {
        if (!repo.markSent(userId, dedupeKey)) return false
        notify(userId, message)
        return true
    }

    private fun validate(t: PushTarget) {
        val uri = runCatching { URI(t.endpoint) }.getOrNull()
        val host = uri?.host?.lowercase()
        val ok = uri != null && uri.scheme == "https" && (uri.port == -1 || uri.port == 443) &&
            host != null && PUSH_HOSTS.any { host == it || host.endsWith(".$it") }
        if (!ok || t.endpoint.length > 1000) throw BadRequestException("알림 구독 주소가 올바르지 않아요")
        // p256dh: 65바이트 공개키, auth: 16바이트 비밀값 (base64url)
        if (decodedSize(t.p256dh) != 65 || decodedSize(t.auth) != 16) throw BadRequestException("알림 구독 키가 올바르지 않아요")
    }

    private fun decodedSize(value: String) = runCatching { Base64.getUrlDecoder().decode(value.trimEnd('=')).size }.getOrDefault(-1)

    companion object {
        /** 크롬·엣지(구글), 파이어폭스(모질라), 사파리·아이폰(애플), 윈도우 알림(마이크로소프트) */
        val PUSH_HOSTS = listOf("fcm.googleapis.com", "updates.push.services.mozilla.com", "push.apple.com", "notify.windows.com")
    }
}
