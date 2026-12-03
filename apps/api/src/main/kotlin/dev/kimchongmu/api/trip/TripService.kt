package dev.kimchongmu.api.trip

import dev.kimchongmu.api.common.BadRequestException
import dev.kimchongmu.api.common.ConflictException
import dev.kimchongmu.api.common.ForbiddenException
import dev.kimchongmu.api.common.NotFoundException
import dev.kimchongmu.api.itinerary.ItineraryRepository
import dev.kimchongmu.api.realtime.TripEvent
import dev.kimchongmu.api.user.UserRepository
import org.springframework.context.ApplicationEventPublisher
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.security.SecureRandom
import java.time.LocalDate

const val ROLE_ORGANIZER = "organizer"
const val ROLE_MEMBER = "member"

data class CreateTripCommand(
    val title: String,
    val city: String?,
    val startDate: LocalDate?,
    val endDate: LocalDate?,
    val baseCurrency: String,
    /** 목적지를 검색해서 골랐을 때의 좌표·나라 (직접 적으면 null) */
    val lat: Double? = null,
    val lng: Double? = null,
    val countryCode: String? = null,
)

data class TripDetail(val trip: Trip, val myRole: String, val members: List<Member>)

data class InvitePreview(val trip: Trip, val organizerNickname: String, val memberCount: Int)

@Service
class TripService(
    private val trips: TripRepository,
    private val users: UserRepository,
    private val itinerary: ItineraryRepository,
    private val events: ApplicationEventPublisher,
) {
    private val random = SecureRandom()

    /**
     * 여행을 만들고, 만든 사람을 총무(organizer)로 넣는다.
     * @Transactional: 두 INSERT 중 하나라도 실패하면 둘 다 취소된다.
     * (여행만 생기고 총무가 없는 반쪽짜리 데이터가 남지 않게)
     */
    @Transactional
    fun create(userId: Long, cmd: CreateTripCommand): TripDetail {
        if (cmd.startDate != null && cmd.endDate != null && cmd.endDate < cmd.startDate) {
            throw BadRequestException("끝나는 날은 시작일과 같거나 뒤여야 해요")
        }
        val tripId = trips.insert(
            title = cmd.title.trim(),
            city = cmd.city?.trim()?.ifBlank { null },
            startDate = cmd.startDate,
            endDate = cmd.endDate,
            baseCurrency = cmd.baseCurrency,
            inviteCode = newInviteCode(),
            createdBy = userId,
            lat = cmd.lat?.takeIf { it in -90.0..90.0 },
            lng = cmd.lng?.takeIf { it in -180.0..180.0 },
            countryCode = cmd.countryCode?.uppercase()?.takeIf { it.matches(Regex("[A-Z]{2}")) },
        )
        trips.addMember(tripId, userId, ROLE_ORGANIZER)
        return detail(tripId, userId)
    }

    /** 여행 상세. 멤버가 아니면 404 */
    fun detail(tripId: Long, userId: Long): TripDetail {
        val role = trips.roleOf(tripId, userId) ?: throw NotFoundException("여행을 찾을 수 없어요")
        val trip = trips.findById(tripId) ?: throw NotFoundException("여행을 찾을 수 없어요")
        return TripDetail(trip, role, trips.members(tripId))
    }

    /**
     * 여행 날짜 정하기·바꾸기 (총무만). 날짜 없이 만든 여행도 나중에 일정을 짤 수 있게.
     * 줄인 기간 밖에 일정이 남아 있으면 409: 일정을 말없이 지우지 않고 먼저 옮기게 한다.
     */
    @Transactional
    fun updateDates(tripId: Long, userId: Long, startDate: LocalDate, endDate: LocalDate): TripDetail {
        val role = trips.roleOf(tripId, userId) ?: throw NotFoundException("여행을 찾을 수 없어요")
        if (role != ROLE_ORGANIZER) throw ForbiddenException("총무만 바꿀 수 있어요")
        if (endDate < startDate) throw BadRequestException("끝나는 날은 시작일과 같거나 뒤여야 해요")
        trips.lockForUpdate(tripId) // 일정 추가·이동과 엇갈리지 않게
        val outside = itinerary.countOutside(tripId, startDate, endDate)
        if (outside > 0) throw ConflictException("그 기간 밖에 일정이 ${outside}개 있어요. 먼저 옮기거나 빼 주세요")
        trips.updateDates(tripId, startDate, endDate)
        events.publishEvent(TripEvent(tripId, TripEvent.TRIP_UPDATED, mapOf("tripId" to tripId)))
        return detail(tripId, userId)
    }

    @Transactional
    fun updateDestination(tripId: Long, userId: Long, city: String?, lat: Double?, lng: Double?, countryCode: String?): TripDetail {
        val role = trips.roleOf(tripId, userId) ?: throw NotFoundException("여행을 찾을 수 없어요")
        if (role != ROLE_ORGANIZER) throw ForbiddenException("총무만 바꿀 수 있어요")
        val name = city?.trim()?.ifBlank { null }
        // 좌표는 둘 다 있고 범위 안일 때만. 이름을 지우면 좌표·나라도 함께 지운다
        val point = if (name != null && lat != null && lng != null && lat in -90.0..90.0 && lng in -180.0..180.0) lat to lng else null
        trips.updateDestination(
            tripId, name, point?.first, point?.second,
            countryCode?.uppercase()?.takeIf { name != null && it.matches(Regex("[A-Z]{2}")) },
        )
        events.publishEvent(TripEvent(tripId, TripEvent.TRIP_UPDATED, mapOf("tripId" to tripId)))
        return detail(tripId, userId)
    }

    fun myTrips(userId: Long): List<TripListRow> = trips.listForUser(userId)

    /** 총무: 여행을 통째로 지운다 (모든 멤버에게서 사라진다). 멤버는 403, 멤버가 아니면 404 */
    @Transactional
    fun delete(tripId: Long, userId: Long) {
        val role = trips.roleOf(tripId, userId) ?: throw NotFoundException("여행을 찾을 수 없어요")
        if (role != ROLE_ORGANIZER) throw ForbiddenException("총무만 여행을 지울 수 있어요")
        trips.delete(tripId)
        // 보고 있던 다른 멤버 화면이 여행 정보를 다시 불러 "찾을 수 없어요"로 바뀌게
        events.publishEvent(TripEvent(tripId, TripEvent.TRIP_UPDATED, mapOf("tripId" to tripId)))
    }

    /**
     * 멤버: 여행에서 나간다 (내 여행 목록에서 사라진다).
     * - 총무는 나갈 수 없다(400). 여행을 지우거나 그대로 둔다.
     * - 지출에 얽혀 있으면 409. 나가면 정산이 어긋나니, 지출을 먼저 정리해야 한다.
     */
    @Transactional
    fun leave(tripId: Long, userId: Long) {
        val role = trips.roleOf(tripId, userId) ?: throw NotFoundException("여행을 찾을 수 없어요")
        if (role == ROLE_ORGANIZER) throw BadRequestException("총무는 나갈 수 없어요. 여행을 삭제해 주세요")
        if (trips.hasExpenses(tripId, userId)) throw ConflictException("정산에 들어간 지출이 있어서 나갈 수 없어요")
        trips.removeMember(tripId, userId)
        events.publishEvent(TripEvent(tripId, TripEvent.TRIP_UPDATED, mapOf("tripId" to tripId)))
    }

    /** 초대 링크 미리보기. 로그인 없이 볼 수 있으니 여행 이름·날짜·인원 정도만 보여준다. */
    fun invitePreview(code: String): InvitePreview {
        val trip = trips.findByInviteCode(code) ?: throw NotFoundException("초대 링크가 올바르지 않아요")
        val organizer = users.findById(trip.createdBy)
        return InvitePreview(trip, organizer?.nickname ?: "총무", trips.memberCount(trip.id))
    }

    /** 초대 링크로 참여. 이미 멤버여도 오류 없이 같은 여행 id를 돌려준다. */
    fun join(code: String, userId: Long): Long {
        val trip = trips.findByInviteCode(code) ?: throw NotFoundException("초대 링크가 올바르지 않아요")
        trips.addMember(trip.id, userId, ROLE_MEMBER)
        return trip.id
    }

    /**
     * 초대 코드: 헷갈리는 글자(0/O, 1/I/L)를 뺀 31글자 중 8자리 → 약 8,500억 가지.
     * 아주 드물게 겹치면 새로 뽑는다. (DB의 UNIQUE 제약이 마지막 안전장치)
     */
    private fun newInviteCode(): String {
        repeat(5) {
            val code = (1..INVITE_CODE_LENGTH).map { INVITE_ALPHABET[random.nextInt(INVITE_ALPHABET.length)] }.joinToString("")
            if (!trips.inviteCodeExists(code)) return code
        }
        error("초대 코드를 만들지 못했습니다")
    }

    companion object {
        const val INVITE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
        const val INVITE_CODE_LENGTH = 8
    }
}
