package dev.kimchongmu.api.trip

import dev.kimchongmu.api.attachment.AttachmentService
import dev.kimchongmu.api.attachment.FileStorage
import dev.kimchongmu.api.attachment.MAX_FILE_BYTES
import dev.kimchongmu.api.attachment.UploadGuard
import dev.kimchongmu.api.common.BadRequestException
import dev.kimchongmu.api.common.NotFoundException
import dev.kimchongmu.api.realtime.TripEvent
import org.springframework.context.ApplicationEventPublisher
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.util.UUID

/** 표지 사진으로 받는 종류. 배경으로 그려야 하니 브라우저가 바로 그리는 것만 (HEIC는 웹에서 줄여 JPG로 보낸다) */
private val COVER_MIMES = setOf("image/jpeg", "image/png", "image/webp")

/** 표지 사진 주소. 사진이 바뀌면 주소(v=)도 바뀌어서, 브라우저가 오래 들고 있어도 새 사진을 받는다 */
fun Trip.coverUrl(): String? = coverKey?.let { "/api/trips/$id/cover?v=${it.take(8)}" }

/**
 * 여행 표지 사진
 * - 총무만 올리고 지운다(멤버는 403). 보기는 멤버 모두.
 * - JPG·PNG·WEBP, 5MB까지. 종류는 파일 앞부분(매직 넘버)으로 판단한다.
 * - 바꾸면 예전 사진 파일은 지운다. 다른 멤버 화면이 따라 바뀌게 trip.updated를 보낸다.
 */
@Service
class TripCoverService(
    private val trips: TripRepository,
    private val storage: FileStorage,
    private val events: ApplicationEventPublisher,
    private val guard: UploadGuard,
) {
    @Transactional
    fun set(tripId: Long, userId: Long, content: ByteArray): Trip {
        trips.requireOrganizer(tripId, userId, "총무만 표지 사진을 바꿀 수 있어요")
        if (content.isEmpty()) throw BadRequestException("빈 파일이에요")
        if (content.size > MAX_FILE_BYTES) throw BadRequestException("사진은 5MB까지 올릴 수 있어요")
        val mime = AttachmentService.detectMime(content)
        if (mime !in COVER_MIMES) throw BadRequestException("사진(JPG·PNG·WEBP)만 올릴 수 있어요")
        guard.check(tripId, userId, content.size, replacingCover = true)

        val old = trips.findById(tripId)?.coverKey
        val key = UUID.randomUUID().toString()
        storage.put(key, content)
        trips.updateCover(tripId, key, content.size)
        old?.let(storage::delete)
        events.publishEvent(TripEvent.tripUpdated(tripId))
        return trips.findById(tripId)!!
    }

    @Transactional
    fun remove(tripId: Long, userId: Long) {
        trips.requireOrganizer(tripId, userId, "총무만 표지 사진을 바꿀 수 있어요")
        val old = trips.findById(tripId)?.coverKey ?: return
        trips.updateCover(tripId, null, null)
        storage.delete(old)
        events.publishEvent(TripEvent.tripUpdated(tripId))
    }

    /** 사진 내용과 종류. 멤버가 아니거나 사진이 없으면 404 */
    fun get(tripId: Long, userId: Long): Pair<String, ByteArray> {
        trips.requireMember(tripId, userId, "사진을 찾을 수 없어요")
        val key = trips.findById(tripId)?.coverKey ?: throw NotFoundException("사진을 찾을 수 없어요")
        val content = storage.get(key) ?: throw NotFoundException("사진을 찾을 수 없어요")
        return (AttachmentService.detectMime(content) ?: "application/octet-stream") to content
    }
}
