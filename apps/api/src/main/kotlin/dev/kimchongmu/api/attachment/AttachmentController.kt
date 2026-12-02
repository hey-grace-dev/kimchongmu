package dev.kimchongmu.api.attachment

import dev.kimchongmu.api.auth.AuthUser
import org.springframework.http.CacheControl
import org.springframework.http.ContentDisposition
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.multipart.MultipartFile
import java.nio.charset.StandardCharsets
import java.time.Duration
import java.time.OffsetDateTime

data class AttachmentResponse(
    val id: Long,
    val fileName: String,
    val mime: String,
    val sizeBytes: Int,
    val uploadedBy: String,
    /** 내가 올린 것인지. 화면에서 지우기 버튼을 보여줄지 정할 때 쓴다 (실제 권한 검사는 서버가 다시 한다) */
    val uploadedByMe: Boolean,
    /** 파일을 여는 주소 (웹 주소 기준 상대 경로) */
    val url: String,
    val createdAt: OffsetDateTime,
)

fun Attachment.toResponse(me: Long) = AttachmentResponse(
    id = id,
    fileName = fileName,
    mime = mime,
    sizeBytes = sizeBytes,
    uploadedBy = uploaderNickname,
    uploadedByMe = uploadedBy == me,
    url = "/api/attachments/$id",
    createdAt = createdAt,
)

/**
 * 바우처 API
 * - POST   /api/bookings/{id}/attachments   올리기 (multipart, 필드 이름 "file")
 * - GET    /api/attachments/{id}            보기 (멤버만, 로그인 쿠키로 확인)
 * - DELETE /api/attachments/{id}            지우기 (올린 사람·총무)
 */
@RestController
class AttachmentController(private val service: AttachmentService) {

    @PostMapping("/api/bookings/{bookingId}/attachments", consumes = [MediaType.MULTIPART_FORM_DATA_VALUE])
    @ResponseStatus(HttpStatus.CREATED)
    fun upload(user: AuthUser, @PathVariable bookingId: Long, @RequestParam("file") file: MultipartFile): AttachmentResponse =
        service.upload(bookingId, user.id, file.originalFilename, file.bytes).toResponse(user.id)

    @GetMapping("/api/attachments/{id}")
    fun download(user: AuthUser, @PathVariable id: Long): ResponseEntity<ByteArray> {
        val (attachment, content) = service.download(id, user.id)
        return ResponseEntity.ok()
            .contentType(MediaType.parseMediaType(attachment.mime))
            // 브라우저에서 바로 열기(inline). 한글 파일 이름은 RFC 5987 방식(filename*=UTF-8'')으로 보낸다
            .header("Content-Disposition", ContentDisposition.inline().filename(attachment.fileName, StandardCharsets.UTF_8).build().toString())
            // 브라우저가 Content-Type을 무시하고 내용을 추측해 실행하지 않게
            .header("X-Content-Type-Options", "nosniff")
            // 혹시 모를 스크립트 실행을 막는 상자(sandbox)에서 열기
            .header("Content-Security-Policy", "sandbox")
            // 개인 바우처라 공용 캐시(CDN)에는 남기지 않고, 내 휴대폰에만 1시간 (당일 모드에서 다시 열 때 빠르게)
            .cacheControl(CacheControl.maxAge(Duration.ofHours(1)).cachePrivate())
            .body(content)
    }

    @DeleteMapping("/api/attachments/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    fun delete(user: AuthUser, @PathVariable id: Long) = service.delete(id, user.id)
}
