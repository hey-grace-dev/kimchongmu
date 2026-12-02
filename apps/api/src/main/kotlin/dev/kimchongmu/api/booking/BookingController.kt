package dev.kimchongmu.api.booking

import dev.kimchongmu.api.attachment.AttachmentResponse
import dev.kimchongmu.api.attachment.toResponse
import dev.kimchongmu.api.auth.AuthUser
import jakarta.validation.Valid
import jakarta.validation.constraints.NotBlank
import jakarta.validation.constraints.Size
import org.springframework.http.HttpStatus
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController
import java.time.LocalDate
import java.time.OffsetDateTime

/** 만들기·고치기 요청. 고칠 때도 모든 칸을 보낸다(빈 칸 = 지우기). 일부만 보내는 방식보다 "지우기"가 헷갈리지 않는다 */
data class BookingRequest(
    @field:NotBlank(message = "할 일 이름을 입력해 주세요")
    @field:Size(max = 200)
    val title: String,
    val type: String = "etc",
    val assigneeId: Long? = null,
    val dueDate: LocalDate? = null,
    @field:Size(max = 2000)
    val memo: String? = null,
)

data class BookingStatusRequest(val status: String)

data class AssigneeResponse(val id: Long, val nickname: String, val avatarUrl: String?)

data class BookingResponse(
    val id: Long,
    val title: String,
    val type: String,
    val status: String,
    val assignee: AssigneeResponse?,
    /** 내가 담당자인지. 화면의 "내가 맡은 일"에 쓴다 */
    val assignedToMe: Boolean,
    /** 내가 만든 것인지. 화면에서 지우기 메뉴를 보여줄지 정할 때 쓴다 (실제 권한 검사는 서버가 다시 한다) */
    val createdByMe: Boolean,
    val dueDate: LocalDate?,
    val memo: String?,
    /** 바우처(예약 확인서·티켓 사진 등) */
    val attachments: List<AttachmentResponse>,
    val createdAt: OffsetDateTime,
)

/**
 * 예약·할 일 API
 * - GET/POST /api/trips/{tripId}/bookings   목록·만들기
 * - PUT      /api/bookings/{id}             고치기 (이름·분류·담당자·마감일·메모)
 * - PUT      /api/bookings/{id}/status      완료(booked)·되돌리기(todo)
 * - DELETE   /api/bookings/{id}             지우기 (만든 사람·총무)
 */
@RestController
class BookingController(private val service: BookingService) {

    @GetMapping("/api/trips/{tripId}/bookings")
    fun list(user: AuthUser, @PathVariable tripId: Long): List<BookingResponse> =
        service.list(tripId, user.id).map { it.toResponse(user.id) }

    @PostMapping("/api/trips/{tripId}/bookings")
    @ResponseStatus(HttpStatus.CREATED)
    fun create(user: AuthUser, @PathVariable tripId: Long, @Valid @RequestBody req: BookingRequest): BookingResponse =
        service.create(tripId, user.id, req.toFields()).toResponse(user.id)

    @PutMapping("/api/bookings/{id}")
    fun update(user: AuthUser, @PathVariable id: Long, @Valid @RequestBody req: BookingRequest): BookingResponse =
        service.update(id, user.id, req.toFields()).toResponse(user.id)

    @PutMapping("/api/bookings/{id}/status")
    fun setStatus(user: AuthUser, @PathVariable id: Long, @RequestBody req: BookingStatusRequest): BookingResponse =
        service.setStatus(id, user.id, req.status).toResponse(user.id)

    @DeleteMapping("/api/bookings/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    fun delete(user: AuthUser, @PathVariable id: Long) = service.delete(id, user.id)
}

private fun BookingRequest.toFields() = BookingFields(title, type, assigneeId, dueDate, memo)

private fun BookingView.toResponse(me: Long) = booking.run {
    BookingResponse(
    id = id,
    title = title,
    type = type,
    status = status,
    assignee = assignee?.let { AssigneeResponse(it.userId, it.nickname, it.avatarUrl) },
    assignedToMe = assignee?.userId == me,
    createdByMe = createdBy == me,
    dueDate = dueDate,
    memo = memo,
    attachments = this@toResponse.attachments.map { it.toResponse(me) },
    createdAt = createdAt,
    )
}
