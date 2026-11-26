package dev.kimchongmu.api.trip

import dev.kimchongmu.api.auth.AuthUser
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController
import java.time.LocalDate

/** 로그인 전에도 보이는 초대 정보. 초대 코드 자체는 다시 돌려주지 않는다. */
data class InvitePreviewResponse(
    val title: String,
    val city: String?,
    val startDate: LocalDate?,
    val endDate: LocalDate?,
    val organizerNickname: String,
    val memberCount: Int,
)

data class JoinResponse(val tripId: Long)

/**
 * 초대 링크 흐름
 * 1. 친구가 카톡에서 /invite/{code} 링크를 누름 → 웹이 GET /api/invites/{code} 로 여행 이름·날짜를 보여줌 (로그인 불필요)
 * 2. "참여하기" → 로그인 안 했으면 카카오 로그인 후 다시 이 화면으로 → POST /api/invites/{code}/join
 */
@RestController
@RequestMapping("/api/invites/{code}")
class InviteController(private val service: TripService) {

    @GetMapping
    fun preview(@PathVariable code: String): InvitePreviewResponse {
        val p = service.invitePreview(code.uppercase())
        return InvitePreviewResponse(
            p.trip.title, p.trip.city, p.trip.startDate, p.trip.endDate, p.organizerNickname, p.memberCount,
        )
    }

    @PostMapping("/join")
    fun join(user: AuthUser, @PathVariable code: String): JoinResponse =
        JoinResponse(service.join(code.uppercase(), user.id))
}
