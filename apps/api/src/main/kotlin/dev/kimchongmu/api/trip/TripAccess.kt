package dev.kimchongmu.api.trip

import dev.kimchongmu.api.common.ForbiddenException
import dev.kimchongmu.api.common.NotFoundException

/**
 * 여행 권한 확인. 서비스마다 같은 규칙을 쓰도록 한곳에 둔다.
 * - 멤버가 아니면 404: 남의 여행·장소·일정은 "있는지조차" 알려주지 않는다.
 * - 총무만 할 수 있는 일을 멤버가 하면 403.
 */

/** 멤버면 역할('organizer' / 'member')을, 아니면 404. notFound는 무엇을 찾다 실패했는지(여행·장소·일정…) */
fun TripRepository.requireRole(tripId: Long, userId: Long, notFound: String = "여행을 찾을 수 없어요"): String =
    roleOf(tripId, userId) ?: throw NotFoundException(notFound)

/** 멤버가 아니면 404 */
fun TripRepository.requireMember(tripId: Long, userId: Long, notFound: String = "여행을 찾을 수 없어요") {
    requireRole(tripId, userId, notFound)
}

/** 총무가 아니면 403 (멤버가 아니면 404) */
fun TripRepository.requireOrganizer(tripId: Long, userId: Long, forbidden: String = "총무만 할 수 있어요", notFound: String = "여행을 찾을 수 없어요") {
    if (requireRole(tripId, userId, notFound) != ROLE_ORGANIZER) throw ForbiddenException(forbidden)
}

/** 총무인지 (멤버가 아니어도 false) */
fun TripRepository.isOrganizer(tripId: Long, userId: Long): Boolean = roleOf(tripId, userId) == ROLE_ORGANIZER
