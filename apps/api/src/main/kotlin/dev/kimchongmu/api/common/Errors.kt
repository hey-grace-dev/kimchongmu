package dev.kimchongmu.api.common

import org.springframework.http.HttpStatus
import org.springframework.web.bind.annotation.ResponseStatus

/**
 * 없는 것, 또는 볼 권한이 없는 것.
 * 남의 여행 id를 넣어 봤을 때 "있긴 한데 못 봄(403)"과 "없음(404)"을 구분해 주면
 * 어떤 id가 존재하는지 알려주는 셈이라, 둘 다 404로 돌려준다.
 */
@ResponseStatus(HttpStatus.NOT_FOUND)
class NotFoundException(message: String = "찾을 수 없습니다") : RuntimeException(message)

/** 요청 값이 규칙에 맞지 않음 (예: 끝나는 날이 시작일보다 앞) */
@ResponseStatus(HttpStatus.BAD_REQUEST)
class BadRequestException(message: String) : RuntimeException(message)

/** 멤버이긴 하지만 이 일을 할 권한이 없음 (예: 총무만 확정할 수 있음) */
@ResponseStatus(HttpStatus.FORBIDDEN)
class ForbiddenException(message: String) : RuntimeException(message)

/** 지금 상태에서는 할 수 없음 (예: 이미 확정된 후보에 투표) */
@ResponseStatus(HttpStatus.CONFLICT)
class ConflictException(message: String) : RuntimeException(message)
