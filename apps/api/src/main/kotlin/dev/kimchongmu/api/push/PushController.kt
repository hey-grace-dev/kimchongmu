package dev.kimchongmu.api.push

import dev.kimchongmu.api.auth.AuthUser
import dev.kimchongmu.api.common.NotFoundException
import org.springframework.http.HttpStatus
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestHeader
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController
import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.time.LocalDate
import java.time.ZoneId

data class PushKeyResponse(val enabled: Boolean, val publicKey: String?)
data class SubscriptionKeys(val p256dh: String, val auth: String)

/** 브라우저의 PushSubscription.toJSON() 모양 그대로 받는다 */
data class SubscribeRequest(val endpoint: String, val keys: SubscriptionKeys)
data class SubscribedResponse(val subscribed: Boolean)

@RestController
class PushController(
    private val push: PushService,
    private val reminders: DailyReminderService,
    private val props: PushProperties,
) {
    /** 알림 기능이 켜져 있는지 + 브라우저가 구독할 때 쓸 공개키 */
    @GetMapping("/api/push/key")
    fun key(user: AuthUser) = PushKeyResponse(push.enabled, push.publicKey.takeIf { push.enabled })

    /** 이 기기가 이미 구독돼 있는지 (화면의 켜기/끄기 상태) */
    @GetMapping("/api/push/subscriptions/status")
    fun status(user: AuthUser, @RequestParam endpoint: String) = SubscribedResponse(push.isSubscribed(user.id, endpoint))

    @PostMapping("/api/push/subscriptions")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    fun subscribe(user: AuthUser, @RequestBody req: SubscribeRequest) =
        push.subscribe(user.id, PushTarget(req.endpoint, req.keys.p256dh, req.keys.auth))

    @DeleteMapping("/api/push/subscriptions")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    fun unsubscribe(user: AuthUser, @RequestParam endpoint: String) = push.unsubscribe(user.id, endpoint)

    /**
     * 아침 알림 보내기. GitHub Actions가 매일 아침 X-Cron-Token을 붙여 부른다.
     * 토큰이 설정 안 됐거나 틀리면 주소가 없는 것처럼 404 (있다는 것조차 알려주지 않는다)
     */
    @PostMapping("/api/internal/daily-reminders")
    fun dailyReminders(@RequestHeader("X-Cron-Token", required = false) token: String?): Map<String, Int> {
        val expected = props.cronToken
        // 문자열 비교에 걸리는 시간으로 토큰을 한 글자씩 맞혀 보는 공격을 막으려고 항상 같은 시간이 걸리는 비교를 쓴다
        val ok = expected.isNotBlank() && token != null &&
            MessageDigest.isEqual(expected.toByteArray(StandardCharsets.UTF_8), token.toByteArray(StandardCharsets.UTF_8))
        if (!ok) throw NotFoundException()
        return mapOf("sent" to reminders.run(LocalDate.now(SEOUL)))
    }

    @ExceptionHandler(PushDisabledException::class)
    @ResponseStatus(HttpStatus.SERVICE_UNAVAILABLE)
    fun disabled(e: PushDisabledException) = mapOf("message" to e.message)

    companion object {
        val SEOUL: ZoneId = ZoneId.of("Asia/Seoul")
    }
}
