package dev.kimchongmu.api.attachment

import dev.kimchongmu.api.common.ForbiddenException
import dev.kimchongmu.api.user.UserRepository
import org.springframework.beans.factory.annotation.Value
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Component
import org.springframework.web.bind.annotation.ResponseStatus

/** 여행·전체 파일 합계 상한을 넘음. 다른 거절(400 종류, 409 개수)과 화면이 구분할 수 있게 507 */
@ResponseStatus(HttpStatus.INSUFFICIENT_STORAGE)
class StorageFullException(message: String) : RuntimeException(message)

/**
 * 파일 올리기 남용 막기 (바우처·표지 사진 공통)
 *
 * 파일 내용을 DB(stored_files)에 저장하므로, 누군가 큰 파일을 계속 올리면 무료 DB가 가득 차
 * 모든 사용자의 저장이 실패한다. 그래서 올리기 전에 세 가지를 본다.
 * 1. 둘러보기(데모) 사용자는 올릴 수 없다. 누구나 로그인 없이 얻는 계정이라 남용하기 쉽다.
 * 2. 여행 하나에 올린 파일 합계 상한 (기본 50MB)
 * 3. 서비스 전체 파일 합계 상한 (기본 400MB). 넘으면 DB를 지키려고 모든 올리기를 멈춘다.
 */
@Component
class UploadGuard(
    private val jdbc: JdbcTemplate,
    private val users: UserRepository,
    @Value("\${app.upload.trip-limit-mb:50}") tripLimitMb: Long,
    @Value("\${app.upload.total-limit-mb:400}") totalLimitMb: Long,
) {
    private val tripLimit = tripLimitMb * 1024 * 1024
    private val totalLimit = totalLimitMb * 1024 * 1024

    /**
     * @param newBytes 이번에 올릴 크기
     * @param replacingCover 표지 사진을 바꾸는 중이면 true (예전 표지는 지워지니 합계에서 뺀다)
     */
    fun check(tripId: Long, userId: Long, newBytes: Int, replacingCover: Boolean = false) {
        if (users.findById(userId)?.demo == true) {
            throw ForbiddenException("둘러보기에서는 파일을 올릴 수 없어요. 카카오로 시작하면 올릴 수 있어요")
        }
        val used = jdbc.queryForObject(
            """
            SELECT
              COALESCE((SELECT sum(a.size_bytes) FROM attachments a JOIN bookings b ON b.id = a.booking_id WHERE b.trip_id = ?), 0)
              + CASE WHEN ? THEN 0 ELSE COALESCE((SELECT f.size_bytes FROM trips t JOIN stored_files f ON f.file_key = t.cover_key WHERE t.id = ?), 0) END
            """.trimIndent(),
            Long::class.java,
            tripId, replacingCover, tripId,
        )!!
        if (used + newBytes > tripLimit) {
            throw StorageFullException("이 여행에 올린 파일이 ${tripLimit / 1024 / 1024}MB를 넘어요. 안 쓰는 파일을 지워 주세요")
        }
        val total = jdbc.queryForObject("SELECT COALESCE(sum(size_bytes), 0) FROM stored_files", Long::class.java)!!
        if (total + newBytes > totalLimit) {
            throw StorageFullException("지금은 파일을 올릴 수 없어요. 잠시 뒤 다시 시도해 주세요")
        }
    }
}
