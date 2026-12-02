package dev.kimchongmu.api.booking

import dev.kimchongmu.api.attachment.Attachment
import dev.kimchongmu.api.attachment.AttachmentRepository
import dev.kimchongmu.api.attachment.FileStorage
import dev.kimchongmu.api.common.BadRequestException
import dev.kimchongmu.api.common.ForbiddenException
import dev.kimchongmu.api.common.NotFoundException
import dev.kimchongmu.api.push.BookingAssigned
import dev.kimchongmu.api.realtime.TripEvent
import dev.kimchongmu.api.trip.ROLE_ORGANIZER
import dev.kimchongmu.api.trip.TripRepository
import org.springframework.context.ApplicationEventPublisher
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

/** 예약 하나와 거기 붙은 바우처들 */
data class BookingView(val booking: Booking, val attachments: List<Attachment>)

const val BOOKING_TODO = "todo"
const val BOOKING_DONE = "booked"

/** DB의 CHECK 제약과 같은 목록. flight 항공, stay 숙소, ticket 입장권·교통권, etc 그 밖의 할 일(환전·유심 등) */
val BOOKING_TYPES = setOf("flight", "stay", "ticket", "etc")

/**
 * 예약·할 일 규칙
 * - 여행 멤버면 누구나 보고, 만들고, 고치고, 완료 표시할 수 있다. (멤버가 아니면 404, 다른 API와 같은 규칙)
 *   친구끼리 서로 대신 체크해 주는 일이 흔해서 담당자만 고치게 막지 않았다.
 * - 담당자는 그 여행의 멤버여야 한다(400). 비워 두면 "담당자 없음".
 * - 지우기는 만든 사람이나 총무만(403). 남이 만든 할 일이 말없이 사라지지 않게.
 * - 바뀌면 커밋 뒤에 실시간 이벤트를 보내, 같은 여행을 보는 멤버 화면이 다시 불러온다.
 */
@Service
class BookingService(
    private val bookings: BookingRepository,
    private val trips: TripRepository,
    private val attachments: AttachmentRepository,
    private val storage: FileStorage,
    private val events: ApplicationEventPublisher,
) {

    /** 목록 + 바우처. 바우처는 여행 전체를 한 번에 읽어 예약별로 나눈다 (쿼리 2번, N+1 방지) */
    fun list(tripId: Long, userId: Long): List<BookingView> {
        requireMember(tripId, userId)
        val files = attachments.listForTrip(tripId)
        return bookings.listForTrip(tripId).map { BookingView(it, files[it.id].orEmpty()) }
    }

    @Transactional
    fun create(tripId: Long, userId: Long, fields: BookingFields): BookingView {
        requireMember(tripId, userId)
        val valid = validate(tripId, fields)
        val id = bookings.insert(tripId, valid, userId)
        events.publishEvent(TripEvent.booking(TripEvent.BOOKING_CREATED, tripId, id))
        announceAssignee(tripId, id, valid, before = null, actorId = userId)
        return view(id)
    }

    @Transactional
    fun update(bookingId: Long, userId: Long, fields: BookingFields): BookingView {
        val booking = findForMember(bookingId, userId)
        val valid = validate(booking.tripId, fields)
        bookings.update(bookingId, valid)
        events.publishEvent(TripEvent.booking(TripEvent.BOOKING_UPDATED, booking.tripId, bookingId))
        announceAssignee(booking.tripId, bookingId, valid, before = booking.assignee?.userId, actorId = userId)
        return view(bookingId)
    }

    /** 완료(booked)·되돌리기(todo). 같은 요청을 여러 번 보내도 결과가 같다 */
    @Transactional
    fun setStatus(bookingId: Long, userId: Long, status: String): BookingView {
        if (status != BOOKING_TODO && status != BOOKING_DONE) throw BadRequestException("상태는 todo 또는 booked예요")
        val booking = findForMember(bookingId, userId)
        if (booking.status != status) {
            bookings.updateStatus(bookingId, status)
            events.publishEvent(TripEvent.booking(TripEvent.BOOKING_UPDATED, booking.tripId, bookingId))
        }
        return view(bookingId)
    }

    @Transactional
    fun delete(bookingId: Long, userId: Long) {
        val booking = findForMember(bookingId, userId)
        val isOrganizer = trips.roleOf(booking.tripId, userId) == ROLE_ORGANIZER
        if (booking.createdBy != userId && !isOrganizer) throw ForbiddenException("만든 사람이나 총무만 지울 수 있어요")
        // attachments 행은 ON DELETE CASCADE로 지워지지만 파일 내용(stored_files)은 따로 지워야 남지 않는다
        attachments.fileKeysForBooking(bookingId).forEach(storage::delete)
        bookings.delete(bookingId)
        events.publishEvent(TripEvent.booking(TripEvent.BOOKING_DELETED, booking.tripId, bookingId))
    }

    /** 담당자가 새로 정해졌고 본인이 아니면 그 사람에게 알림 (스스로 맡은 건 알릴 필요 없음) */
    private fun announceAssignee(tripId: Long, bookingId: Long, f: BookingFields, before: Long?, actorId: Long) {
        val assignee = f.assigneeId ?: return
        if (assignee == before || assignee == actorId) return
        events.publishEvent(BookingAssigned(tripId, bookingId, f.title, assignee, actorId))
    }

    /** 앞뒤 공백 정리, 분류·담당자 확인 */
    private fun validate(tripId: Long, f: BookingFields): BookingFields {
        val title = f.title.trim()
        if (title.isEmpty()) throw BadRequestException("할 일 이름을 입력해 주세요")
        if (f.type !in BOOKING_TYPES) throw BadRequestException("알 수 없는 분류예요")
        if (f.assigneeId != null && trips.roleOf(tripId, f.assigneeId) == null) {
            throw BadRequestException("담당자는 여행 멤버 중에서 골라 주세요")
        }
        return f.copy(title = title, memo = f.memo?.trim()?.ifBlank { null })
    }

    private fun view(bookingId: Long) = BookingView(bookings.findById(bookingId)!!, attachments.listForBooking(bookingId))

    private fun requireMember(tripId: Long, userId: Long) {
        trips.roleOf(tripId, userId) ?: throw NotFoundException("여행을 찾을 수 없어요")
    }

    /** 할 일을 찾고, 그 할 일이 속한 여행의 멤버인지 확인한다. 아니면 할 일이 없는 것처럼 404 */
    private fun findForMember(bookingId: Long, userId: Long): Booking {
        val booking = bookings.findById(bookingId) ?: throw NotFoundException("할 일을 찾을 수 없어요")
        trips.roleOf(booking.tripId, userId) ?: throw NotFoundException("할 일을 찾을 수 없어요")
        return booking
    }
}
