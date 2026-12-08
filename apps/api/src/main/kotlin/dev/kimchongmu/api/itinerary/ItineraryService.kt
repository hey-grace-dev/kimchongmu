package dev.kimchongmu.api.itinerary

import dev.kimchongmu.api.common.BadRequestException
import dev.kimchongmu.api.common.ConflictException
import dev.kimchongmu.api.common.NotFoundException
import dev.kimchongmu.api.place.AddPlaceCommand
import dev.kimchongmu.api.place.PLACE_CATEGORIES
import dev.kimchongmu.api.place.PlaceRepository
import dev.kimchongmu.api.place.STATUS_CONFIRMED
import dev.kimchongmu.api.realtime.TripEvent
import dev.kimchongmu.api.trip.Trip
import dev.kimchongmu.api.trip.TripRepository
import dev.kimchongmu.api.trip.requireMember
import org.springframework.context.ApplicationEventPublisher
import org.springframework.dao.DuplicateKeyException
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.time.LocalDate
import java.time.LocalTime

data class AddItineraryCommand(
    val placeId: Long?,
    val title: String?,
    val dayDate: LocalDate,
    /** 지도에서 새로 찾은 장소. 있으면 확정된 장소로 만들고 그 장소를 일정에 넣는다 */
    val newPlace: AddPlaceCommand? = null,
)

data class ItineraryDetailsCommand(val version: Int, val startTime: LocalTime?, val memo: String?, val title: String?)

/**
 * 일정 규칙
 * - 여행 멤버면 누구나 보고 고칠 수 있다. (멤버가 아니면 404, 다른 API와 같은 규칙)
 * - 날짜는 여행 기간 안에서만. 여행 날짜가 정해지지 않았으면 일정을 넣을 수 없다(409).
 * - 장소는 "확정"된 것만, 그리고 한 번만 넣을 수 있다.
 * - 일정 화면에서 지도로 새 장소를 찾아 넣으면, 그 장소는 투표 없이 확정된 장소로 함께 만들어진다
 *   (직접 적는 일정처럼 멤버 누구나. 후보·투표 탭의 확정 목록에도 보인다).
 *
 * 동시 편집
 * - 같은 항목을 두 사람이 동시에 고치면 version이 다른 쪽이 409를 받는다(낙관적 잠금).
 *   화면은 최신 일정을 다시 불러와 보여준다.
 * - 순서를 다시 매기는 작업(추가·이동)은 여행 행을 잠가(SELECT … FOR UPDATE) 여행마다 한 번에 하나씩 실행한다.
 *   둘이 동시에 순서를 다시 매기면 서로의 sort_order가 섞여 순서가 깨질 수 있어서다.
 */
@Service
class ItineraryService(
    private val items: ItineraryRepository,
    private val trips: TripRepository,
    private val places: PlaceRepository,
    private val events: ApplicationEventPublisher,
) {

    fun list(tripId: Long, userId: Long): List<ItineraryItem> {
        trips.requireMember(tripId, userId)
        return items.listForTrip(tripId)
    }

    @Transactional
    fun add(tripId: Long, userId: Long, cmd: AddItineraryCommand): ItineraryItem {
        trips.requireMember(tripId, userId)
        val trip = trips.lockForUpdate(tripId)
        requireInTrip(trip, cmd.dayDate)

        val title = cmd.title?.trim()?.ifBlank { null }
        val newPlace = cmd.newPlace
        if (newPlace != null) {
            val category = newPlace.category?.ifBlank { null }
            if (category != null && category !in PLACE_CATEGORIES) throw BadRequestException("알 수 없는 분류예요")
            val placeId = places.insert(
                tripId = tripId,
                name = newPlace.name.trim(),
                address = newPlace.address?.trim()?.ifBlank { null },
                localAddress = null,
                mapUrl = null,
                category = category,
                addedBy = userId,
                lat = newPlace.lat?.takeIf { it in -90.0..90.0 },
                lng = newPlace.lng?.takeIf { it in -180.0..180.0 },
                googlePlaceId = newPlace.googlePlaceId?.trim()?.ifBlank { null }?.take(300),
            )
            places.updateStatus(placeId, STATUS_CONFIRMED)
            events.publishEvent(TripEvent.place(TripEvent.PLACE_CREATED, tripId, placeId))
            val id = items.insertAtEnd(tripId, placeId, null, cmd.dayDate)
            events.publishEvent(TripEvent.itinerary(TripEvent.ITINERARY_CREATED, tripId, id))
            return items.findById(id)!!
        }
        if (cmd.placeId != null) {
            val place = places.findById(cmd.placeId)
            if (place == null || place.tripId != tripId) throw NotFoundException("장소를 찾을 수 없어요")
            if (place.status != STATUS_CONFIRMED) throw ConflictException("확정된 장소만 일정에 넣을 수 있어요")
            if (items.isScheduled(place.id)) throw ConflictException("이미 일정에 있는 장소예요")
        } else if (title == null) {
            throw BadRequestException("일정 이름을 입력해 주세요")
        }

        val id = try {
            // 장소 일정에는 제목을 따로 두지 않는다 (장소 이름을 쓴다)
            items.insertAtEnd(tripId, cmd.placeId, if (cmd.placeId == null) title else null, cmd.dayDate)
        } catch (e: DuplicateKeyException) {
            throw ConflictException("이미 일정에 있는 장소예요") // 마지막 안전장치: 유니크 인덱스
        }
        events.publishEvent(TripEvent.itinerary(TripEvent.ITINERARY_CREATED, tripId, id))
        return items.findById(id)!!
    }

    /**
     * 옮기기: dayDate의 afterItemId 바로 다음으로 (null이면 그날 맨 앞).
     * "몇 번째"가 아니라 "누구 다음"으로 받는다. 그사이 다른 사람이 항목을 넣어도 의도한 자리에 들어간다.
     * @return 이 여행의 일정 전체. 다른 항목의 순서도 바뀌므로 화면이 한 번에 맞출 수 있게 전부 돌려준다.
     */
    @Transactional
    fun move(itemId: Long, userId: Long, version: Int, dayDate: LocalDate, afterItemId: Long?): List<ItineraryItem> {
        val item = findForMember(itemId, userId)
        val trip = trips.lockForUpdate(item.tripId)
        requireInTrip(trip, dayDate)

        val others = items.dayItemIds(item.tripId, dayDate).filter { it != itemId }
        if (afterItemId != null && afterItemId !in others) {
            // 기준 항목이 그사이 다른 날로 옮겨졌거나 지워졌다
            throw ConflictException("다른 사람이 일정을 바꿨어요")
        }
        if (items.moveToDay(itemId, dayDate, version) == 0) throw ConflictException("다른 사람이 일정을 바꿨어요")

        val at = if (afterItemId == null) 0 else others.indexOf(afterItemId) + 1
        items.setOrder(others.toMutableList().apply { add(at, itemId) })
        events.publishEvent(TripEvent.itinerary(TripEvent.ITINERARY_UPDATED, item.tripId, itemId))
        return items.listForTrip(item.tripId)
    }

    /** 시간·메모(·직접 적은 일정이면 제목)를 바꾼다. 보낸 값으로 통째로 바꾼다(null이면 지움). */
    @Transactional
    fun updateDetails(itemId: Long, userId: Long, cmd: ItineraryDetailsCommand): ItineraryItem {
        val item = findForMember(itemId, userId)
        val title = if (item.place == null) {
            cmd.title?.trim()?.ifBlank { null } ?: throw BadRequestException("일정 이름을 입력해 주세요")
        } else {
            null
        }
        val memo = cmd.memo?.trim()?.ifBlank { null }
        if (items.updateDetails(itemId, cmd.startTime, memo, title, cmd.version) == 0) {
            throw ConflictException("다른 사람이 일정을 바꿨어요")
        }
        events.publishEvent(TripEvent.itinerary(TripEvent.ITINERARY_UPDATED, item.tripId, itemId))
        return items.findById(itemId)!!
    }

    /**
     * 직접 적은 일정에 지도 위치를 붙이거나(지도에서 주소·장소 찾기) 뗀다(null).
     * 장소 일정은 장소의 위치를 쓰므로 400.
     */
    @Transactional
    fun updateLocation(itemId: Long, userId: Long, version: Int, location: ItineraryLocation?): ItineraryItem {
        val item = findForMember(itemId, userId)
        if (item.place != null) throw BadRequestException("장소 일정은 장소의 위치를 써요")
        val clean = location?.let {
            if (it.lat !in -90.0..90.0 || it.lng !in -180.0..180.0) throw BadRequestException("위치가 올바르지 않아요")
            ItineraryLocation(it.lat, it.lng, it.address?.trim()?.ifBlank { null }?.take(500))
        }
        if (items.updateLocation(itemId, clean, version) == 0) throw ConflictException("다른 사람이 일정을 바꿨어요")
        events.publishEvent(TripEvent.itinerary(TripEvent.ITINERARY_UPDATED, item.tripId, itemId))
        return items.findById(itemId)!!
    }

    /** 일정에서 빼기. 장소 자체는 그대로 확정 상태로 남는다. */
    @Transactional
    fun delete(itemId: Long, userId: Long) {
        val item = findForMember(itemId, userId)
        items.delete(itemId)
        events.publishEvent(TripEvent.itinerary(TripEvent.ITINERARY_DELETED, item.tripId, itemId))
    }


    private fun findForMember(itemId: Long, userId: Long): ItineraryItem {
        val item = items.findById(itemId) ?: throw NotFoundException("일정을 찾을 수 없어요")
        trips.requireMember(item.tripId, userId, "일정을 찾을 수 없어요")
        return item
    }

    private fun requireInTrip(trip: Trip, day: LocalDate) {
        val start = trip.startDate
        val end = trip.endDate
        if (start == null || end == null) throw ConflictException("여행 날짜를 먼저 정해 주세요")
        if (day < start || day > end) throw BadRequestException("여행 기간 안의 날짜를 골라 주세요")
    }
}
