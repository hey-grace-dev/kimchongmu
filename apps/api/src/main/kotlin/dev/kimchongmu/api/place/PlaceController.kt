package dev.kimchongmu.api.place

import dev.kimchongmu.api.auth.AuthUser
import jakarta.validation.Valid
import jakarta.validation.constraints.NotBlank
import jakarta.validation.constraints.Size
import org.springframework.http.HttpStatus
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController
import java.time.OffsetDateTime

data class AddPlaceRequest(
    @field:NotBlank(message = "장소 이름을 입력해 주세요")
    @field:Size(max = 200)
    val name: String,
    @field:Size(max = 500)
    val address: String? = null,
    @field:Size(max = 2000)
    val mapUrl: String? = null,
    val category: String? = null,
    @field:Size(max = 500)
    val localAddress: String? = null,
    /** 장소 검색으로 골랐을 때의 좌표 */
    val lat: Double? = null,
    val lng: Double? = null,
    /** 장소 검색으로 골랐을 때의 Google 장소 ID (사진을 보여줄 때 쓴다) */
    @field:Size(max = 300)
    val googlePlaceId: String? = null,
    /** 사진이 없을 때 보여줄 이모지 */
    @field:Size(max = 32)
    val emoji: String? = null,
)

data class EmojiRequest(@field:Size(max = 32) val emoji: String? = null)

data class VoterResponse(val id: Long, val nickname: String, val avatarUrl: String?)

data class PlaceResponse(
    val id: Long,
    val name: String,
    val address: String?,
    val localAddress: String?,
    val lat: Double?,
    val lng: Double?,
    val mapUrl: String?,
    val category: String?,
    /** 있으면 화면이 /api/geo/photo/{googlePlaceId}로 사진을 띄운다. 없으면 기본 이미지 */
    val googlePlaceId: String?,
    /** 사진이 없을 때 보여줄 이모지. null이면 화면이 분류별 기본 이모지를 쓴다 */
    val emoji: String?,
    val status: String,
    val addedBy: VoterResponse,
    /** 내가 올린 후보인지. 화면에서 삭제 메뉴를 보여줄지 정할 때 쓴다 (실제 권한 검사는 서버가 다시 한다) */
    val addedByMe: Boolean,
    val voteCount: Int,
    val votedByMe: Boolean,
    val voters: List<VoterResponse>,
    val createdAt: OffsetDateTime,
)

/**
 * 후보·투표 API (기획서 "API 설계" 표 기준)
 * - GET/POST /api/trips/{id}/places      후보 목록·등록
 * - PUT/DELETE /api/places/{id}/vote     투표·취소 (같은 요청을 여러 번 보내도 결과가 같다)
 * - POST /api/places/{id}/confirm|drop|reopen  총무: 확정·제외·후보로 되돌리기
 * - PUT /api/places/{id}/emoji           올린 사람·총무: 사진 대신 보여줄 이모지 바꾸기
 * - DELETE /api/places/{id}              올린 사람·총무: 후보 삭제
 */
@RestController
class PlaceController(private val service: PlaceService) {

    @GetMapping("/api/trips/{tripId}/places")
    fun list(user: AuthUser, @PathVariable tripId: Long): List<PlaceResponse> =
        service.list(tripId, user.id).map { it.toResponse(user.id) }

    @PostMapping("/api/trips/{tripId}/places")
    @ResponseStatus(HttpStatus.CREATED)
    fun add(user: AuthUser, @PathVariable tripId: Long, @Valid @RequestBody req: AddPlaceRequest): PlaceResponse =
        service.add(tripId, user.id, AddPlaceCommand(req.name, req.address, req.mapUrl, req.category, req.localAddress, req.lat, req.lng, req.googlePlaceId, req.emoji)).toResponse(user.id)

    @PutMapping("/api/places/{id}/vote")
    fun vote(user: AuthUser, @PathVariable id: Long): PlaceResponse = service.vote(id, user.id, on = true).toResponse(user.id)

    @DeleteMapping("/api/places/{id}/vote")
    fun unvote(user: AuthUser, @PathVariable id: Long): PlaceResponse = service.vote(id, user.id, on = false).toResponse(user.id)

    @PostMapping("/api/places/{id}/confirm")
    fun confirm(user: AuthUser, @PathVariable id: Long) = service.changeStatus(id, user.id, STATUS_CONFIRMED).toResponse(user.id)

    @PostMapping("/api/places/{id}/drop")
    fun drop(user: AuthUser, @PathVariable id: Long) = service.changeStatus(id, user.id, STATUS_DROPPED).toResponse(user.id)

    @PostMapping("/api/places/{id}/reopen")
    fun reopen(user: AuthUser, @PathVariable id: Long) = service.changeStatus(id, user.id, STATUS_CANDIDATE).toResponse(user.id)

    /** 이모지 바꾸기 (올린 사람·총무). emoji를 비우면 분류 기본값으로 돌아간다 */
    @PutMapping("/api/places/{id}/emoji")
    fun emoji(user: AuthUser, @PathVariable id: Long, @Valid @RequestBody req: EmojiRequest) =
        service.changeEmoji(id, user.id, req.emoji).toResponse(user.id)

    @DeleteMapping("/api/places/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    fun delete(user: AuthUser, @PathVariable id: Long) = service.delete(id, user.id)
}

private fun PlaceRow.toResponse(me: Long) = PlaceResponse(
    id = place.id,
    name = place.name,
    address = place.address,
    localAddress = place.localAddress,
    lat = place.lat,
    lng = place.lng,
    mapUrl = place.mapUrl,
    category = place.category,
    googlePlaceId = place.googlePlaceId,
    emoji = place.emoji,
    status = place.status,
    addedBy = VoterResponse(place.addedBy, addedByNickname, null),
    addedByMe = place.addedBy == me,
    voteCount = voters.size,
    votedByMe = voters.any { it.userId == me },
    voters = voters.map { VoterResponse(it.userId, it.nickname, it.avatarUrl) },
    createdAt = place.createdAt,
)
