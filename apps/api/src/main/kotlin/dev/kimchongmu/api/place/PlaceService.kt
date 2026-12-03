package dev.kimchongmu.api.place

import dev.kimchongmu.api.common.BadRequestException
import dev.kimchongmu.api.common.ConflictException
import dev.kimchongmu.api.common.ForbiddenException
import dev.kimchongmu.api.common.NotFoundException
import dev.kimchongmu.api.itinerary.ItineraryRepository
import dev.kimchongmu.api.realtime.TripEvent
import dev.kimchongmu.api.trip.ROLE_ORGANIZER
import dev.kimchongmu.api.trip.TripRepository
import org.springframework.context.ApplicationEventPublisher
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.net.URI

const val STATUS_CANDIDATE = "candidate"
const val STATUS_CONFIRMED = "confirmed"
const val STATUS_DROPPED = "dropped"

/** 화면에서 고를 수 있는 분류. DB에는 제약이 없어서 여기서 검사한다. */
val PLACE_CATEGORIES = setOf("food", "cafe", "sight", "shopping", "activity", "etc")

data class AddPlaceCommand(
    val name: String,
    val address: String?,
    val mapUrl: String?,
    val category: String?,
    val localAddress: String? = null,
    val lat: Double? = null,
    val lng: Double? = null,
    val googlePlaceId: String? = null,
)

/**
 * 후보·투표 규칙
 * - 여행 멤버만 보고, 올리고, 투표할 수 있다. (멤버가 아니면 여행이 없는 것처럼 404)
 * - 투표는 "후보" 상태일 때만. 확정·제외된 장소에는 투표할 수 없다(409).
 * - 확정·제외·되돌리기는 총무만(403). 확정을 풀면 일정에서도 빠진다.
 * - 삭제는 올린 사람이나 총무만, 그리고 후보 상태일 때만.
 *
 * 바꾸는 함수는 모두 [TripEvent]를 낸다. 이벤트는 트랜잭션이 커밋된 뒤에만 구독자에게 나가므로
 * (realtime/TripEventRelay) 바꾸는 함수에는 @Transactional이 꼭 있어야 한다.
 */
@Service
class PlaceService(
    private val places: PlaceRepository,
    private val trips: TripRepository,
    private val itinerary: ItineraryRepository,
    private val events: ApplicationEventPublisher,
) {

    fun list(tripId: Long, userId: Long): List<PlaceRow> {
        requireMember(tripId, userId)
        return places.listForTrip(tripId)
    }

    @Transactional
    fun add(tripId: Long, userId: Long, cmd: AddPlaceCommand): PlaceRow {
        requireMember(tripId, userId)
        val category = cmd.category?.ifBlank { null }
        if (category != null && category !in PLACE_CATEGORIES) throw BadRequestException("알 수 없는 분류예요")
        val id = places.insert(
            tripId = tripId,
            name = cmd.name.trim(),
            address = cmd.address?.trim()?.ifBlank { null },
            localAddress = cmd.localAddress?.trim()?.ifBlank { null },
            mapUrl = cmd.mapUrl?.trim()?.ifBlank { null }?.also(::requireWebUrl),
            category = category,
            addedBy = userId,
            lat = cmd.lat?.takeIf { it in -90.0..90.0 },
            lng = cmd.lng?.takeIf { it in -180.0..180.0 },
            googlePlaceId = cmd.googlePlaceId?.trim()?.ifBlank { null }?.take(300),
        )
        events.publishEvent(TripEvent.place(TripEvent.PLACE_CREATED, tripId, id))
        return row(tripId, id)
    }

    @Transactional
    fun vote(placeId: Long, userId: Long, on: Boolean): PlaceRow {
        val place = findForMember(placeId, userId)
        if (place.status != STATUS_CANDIDATE) throw ConflictException("투표가 끝난 장소예요")
        if (on) places.addVote(placeId, userId) else places.removeVote(placeId, userId)
        events.publishEvent(TripEvent.place(TripEvent.PLACE_UPDATED, place.tripId, placeId))
        return row(place.tripId, placeId)
    }

    @Transactional
    fun changeStatus(placeId: Long, userId: Long, status: String): PlaceRow {
        val place = findForMember(placeId, userId)
        if (trips.roleOf(place.tripId, userId) != ROLE_ORGANIZER) throw ForbiddenException("총무만 할 수 있어요")
        // 일정 추가와 같은 잠금: "확정 확인 → 일정에 넣기" 사이에 확정이 풀려 후보가 일정에 남는 일을 막는다
        trips.lockForUpdate(place.tripId)
        places.updateStatus(placeId, status)
        events.publishEvent(TripEvent.place(TripEvent.PLACE_UPDATED, place.tripId, placeId))
        // 확정을 풀면(제외·후보로) 일정에서도 뺀다. 일정에는 확정된 장소만 있다.
        if (status != STATUS_CONFIRMED) {
            itinerary.deleteByPlace(placeId)?.let {
                events.publishEvent(TripEvent.itinerary(TripEvent.ITINERARY_DELETED, place.tripId, it))
            }
        }
        return row(place.tripId, placeId)
    }

    @Transactional
    fun delete(placeId: Long, userId: Long) {
        val place = findForMember(placeId, userId)
        val isOrganizer = trips.roleOf(place.tripId, userId) == ROLE_ORGANIZER
        if (place.addedBy != userId && !isOrganizer) throw ForbiddenException("올린 사람이나 총무만 지울 수 있어요")
        if (place.status != STATUS_CANDIDATE) throw ConflictException("확정·제외된 장소는 먼저 후보로 되돌려 주세요")
        places.delete(placeId)
        events.publishEvent(TripEvent.place(TripEvent.PLACE_DELETED, place.tripId, placeId))
    }

    private fun requireMember(tripId: Long, userId: Long) {
        trips.roleOf(tripId, userId) ?: throw NotFoundException("여행을 찾을 수 없어요")
    }

    /** 장소를 찾고, 그 장소가 속한 여행의 멤버인지 확인한다. 아니면 장소가 없는 것처럼 404 */
    private fun findForMember(placeId: Long, userId: Long): Place {
        val place = places.findById(placeId) ?: throw NotFoundException("장소를 찾을 수 없어요")
        trips.roleOf(place.tripId, userId) ?: throw NotFoundException("장소를 찾을 수 없어요")
        return place
    }

    private fun row(tripId: Long, placeId: Long): PlaceRow =
        places.listForTrip(tripId).first { it.place.id == placeId }

    /**
     * 지도 링크는 http/https 주소만 받는다.
     * "javascript:alert(1)" 같은 값을 받으면 다른 멤버가 링크를 누를 때 스크립트가 실행될 수 있다(XSS).
     */
    private fun requireWebUrl(url: String) {
        val scheme = runCatching { URI(url).scheme?.lowercase() }.getOrNull()
        if (scheme != "http" && scheme != "https") throw BadRequestException("지도 링크는 http 또는 https 주소여야 해요")
    }
}
