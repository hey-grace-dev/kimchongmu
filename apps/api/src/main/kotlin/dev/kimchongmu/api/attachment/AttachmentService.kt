package dev.kimchongmu.api.attachment

import dev.kimchongmu.api.booking.BookingRepository
import dev.kimchongmu.api.common.BadRequestException
import dev.kimchongmu.api.common.ConflictException
import dev.kimchongmu.api.common.ForbiddenException
import dev.kimchongmu.api.common.NotFoundException
import dev.kimchongmu.api.realtime.TripEvent
import dev.kimchongmu.api.trip.TripRepository
import dev.kimchongmu.api.trip.isOrganizer
import dev.kimchongmu.api.trip.requireMember
import org.springframework.context.ApplicationEventPublisher
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.util.UUID

const val MAX_FILE_BYTES = 5 * 1024 * 1024
const val MAX_FILES_PER_BOOKING = 10

/**
 * 바우처 규칙
 * - 여행 멤버만 올리고 볼 수 있다(아니면 404). 지우기는 올린 사람이나 총무만(403).
 * - 사진(JPG·PNG·WEBP·HEIC)과 PDF만, 5MB까지, 예약 하나에 10개까지. 여행·전체 합계 상한과 데모 금지는 UploadGuard.
 * - 파일 종류는 사용자가 보낸 Content-Type을 믿지 않고 파일 앞부분(매직 넘버)으로 판단한다.
 *   "사진.jpg"라는 이름으로 HTML을 올려 다른 멤버 브라우저에서 스크립트가 실행되는 일을 막는다.
 * - 올리거나 지우면 그 예약이 바뀐 것이므로 booking.updated 이벤트를 보낸다.
 */
@Service
class AttachmentService(
    private val attachments: AttachmentRepository,
    private val bookings: BookingRepository,
    private val trips: TripRepository,
    private val storage: FileStorage,
    private val events: ApplicationEventPublisher,
    private val guard: UploadGuard,
) {

    @Transactional
    fun upload(bookingId: Long, userId: Long, originalName: String?, content: ByteArray): Attachment {
        val booking = bookings.findById(bookingId) ?: throw NotFoundException("할 일을 찾을 수 없어요")
        trips.requireMember(booking.tripId, userId, "할 일을 찾을 수 없어요")

        if (content.isEmpty()) throw BadRequestException("빈 파일이에요")
        if (content.size > MAX_FILE_BYTES) throw BadRequestException("파일은 5MB까지 올릴 수 있어요")
        val mime = detectMime(content) ?: throw BadRequestException("사진(JPG·PNG·WEBP·HEIC)이나 PDF만 올릴 수 있어요")
        if (attachments.countForBooking(bookingId) >= MAX_FILES_PER_BOOKING) {
            throw ConflictException("바우처는 한 항목에 ${MAX_FILES_PER_BOOKING}개까지 올릴 수 있어요")
        }
        guard.check(booking.tripId, userId, content.size) // 데모 사용자·여행 합계·전체 합계 상한

        val key = UUID.randomUUID().toString()
        storage.put(key, content) // DB 저장소라 같은 트랜잭션: 아래 insert가 실패하면 파일도 함께 취소된다
        val id = attachments.insert(bookingId, key, safeFileName(originalName, mime), mime, content.size, userId)
        events.publishEvent(TripEvent.booking(TripEvent.BOOKING_UPDATED, booking.tripId, bookingId))
        return attachments.findById(id)!!
    }

    /** 파일 내려받기(보기). 멤버가 아니면 파일이 없는 것처럼 404 */
    fun download(attachmentId: Long, userId: Long): Pair<Attachment, ByteArray> {
        val attachment = findForMember(attachmentId, userId)
        val content = storage.get(attachment.fileKey) ?: throw NotFoundException("파일을 찾을 수 없어요")
        return attachment to content
    }

    @Transactional
    fun delete(attachmentId: Long, userId: Long) {
        val attachment = findForMember(attachmentId, userId)
        val isOrganizer = trips.isOrganizer(attachment.tripId, userId)
        if (attachment.uploadedBy != userId && !isOrganizer) throw ForbiddenException("올린 사람이나 총무만 지울 수 있어요")
        attachments.delete(attachmentId)
        storage.delete(attachment.fileKey)
        events.publishEvent(TripEvent.booking(TripEvent.BOOKING_UPDATED, attachment.tripId, attachment.bookingId))
    }

    private fun findForMember(attachmentId: Long, userId: Long): Attachment {
        val attachment = attachments.findById(attachmentId) ?: throw NotFoundException("파일을 찾을 수 없어요")
        trips.requireMember(attachment.tripId, userId, "파일을 찾을 수 없어요")
        return attachment
    }

    companion object {
        /** 파일 앞부분(매직 넘버)으로 종류를 알아낸다. 허용하지 않는 종류면 null */
        fun detectMime(b: ByteArray): String? {
            fun at(offset: Int, vararg bytes: Int) =
                b.size >= offset + bytes.size && bytes.indices.all { b[offset + it] == bytes[it].toByte() }
            fun ascii(offset: Int, text: String) = at(offset, *text.map { it.code }.toIntArray())
            return when {
                at(0, 0xFF, 0xD8, 0xFF) -> "image/jpeg"
                at(0, 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A) -> "image/png"
                ascii(0, "RIFF") && ascii(8, "WEBP") -> "image/webp"
                ascii(4, "ftyp") && listOf("heic", "heix", "hevc", "mif1", "msf1").any { ascii(8, it) } -> "image/heic"
                ascii(0, "%PDF-") -> "application/pdf"
                else -> null
            }
        }

        /** 경로·제어 문자를 빼고 255자까지. 이름이 없으면 종류에 맞는 기본 이름 */
        fun safeFileName(name: String?, mime: String): String {
            val base = name?.substringAfterLast('/')?.substringAfterLast('\\')
                ?.filter { it >= ' ' && it != '\u007f' }?.trim()?.take(255)
            if (!base.isNullOrEmpty()) return base
            return if (mime == "application/pdf") "바우처.pdf" else "바우처.${mime.substringAfter('/')}"
        }
    }
}
