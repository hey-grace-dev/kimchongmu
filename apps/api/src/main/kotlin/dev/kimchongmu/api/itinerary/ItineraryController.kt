package dev.kimchongmu.api.itinerary

import dev.kimchongmu.api.auth.AuthUser
import dev.kimchongmu.api.place.AddPlaceCommand
import jakarta.validation.Valid
import jakarta.validation.constraints.NotBlank
import jakarta.validation.constraints.Pattern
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
import java.time.LocalDate
import java.time.LocalTime
import java.time.format.DateTimeFormatter

data class AddItineraryRequest(
    val placeId: Long? = null,
    @field:Size(max = 200)
    val title: String? = null,
    val dayDate: LocalDate,
    /** 지도에서 새로 찾은 장소를 바로 일정에 넣을 때. 확정된 장소로 함께 만들어진다 */
    @field:Valid
    val place: NewItineraryPlaceRequest? = null,
)

data class NewItineraryPlaceRequest(
    @field:NotBlank(message = "장소 이름을 입력해 주세요")
    @field:Size(max = 200)
    val name: String,
    @field:Size(max = 500)
    val address: String? = null,
    val category: String? = null,
    val lat: Double? = null,
    val lng: Double? = null,
    @field:Size(max = 300)
    val googlePlaceId: String? = null,
)

data class MoveItineraryRequest(val version: Int, val dayDate: LocalDate, val afterItemId: Long? = null)

data class ItineraryDetailsRequest(
    val version: Int,
    /** "09:30" 처럼 시:분. 비우면 시간 없음 */
    @field:Pattern(regexp = "([01]\\d|2[0-3]):[0-5]\\d", message = "시간은 09:30처럼 적어 주세요")
    val startTime: String? = null,
    @field:Size(max = 500)
    val memo: String? = null,
    @field:Size(max = 200)
    val title: String? = null,
)

/** 직접 적은 일정의 위치. 둘 다 null이면 위치 지우기 */
data class ItineraryLocationRequest(
    val version: Int,
    val lat: Double? = null,
    val lng: Double? = null,
    @field:Size(max = 500)
    val address: String? = null,
)

data class ItineraryLocationResponse(val lat: Double, val lng: Double, val address: String?)

data class ItineraryPlaceResponse(
    val id: Long,
    val name: String,
    val address: String?,
    val localAddress: String?,
    val mapUrl: String?,
    val category: String?,
    val lat: Double?,
    val lng: Double?,
    val googlePlaceId: String?,
    val emoji: String?,
)

data class ItineraryItemResponse(
    val id: Long,
    val dayDate: LocalDate,
    val sortOrder: Int,
    /** "09:30" 또는 null */
    val startTime: String?,
    val memo: String?,
    /** 직접 적은 일정의 이름. 장소 일정이면 null이고 place.name을 쓴다 */
    val title: String?,
    val version: Int,
    val place: ItineraryPlaceResponse?,
    /** 직접 적은 일정에 붙인 지도 위치. 장소 일정이면 null (place의 좌표를 쓴다) */
    val location: ItineraryLocationResponse?,
)

/**
 * 일정 API
 * - GET/POST /api/trips/{id}/itinerary        일정 전체(날짜·순서대로)·추가(그날 맨 뒤)
 * - PUT /api/itinerary/{id}/position           옮기기 {version, dayDate, afterItemId} → 일정 전체
 * - PUT /api/itinerary/{id}                    시간·메모·제목 {version, …}
 * - PUT /api/itinerary/{id}/location           직접 적은 일정의 지도 위치 {version, lat, lng, address} (lat·lng 없으면 지움)
 * - DELETE /api/itinerary/{id}                 일정에서 빼기
 * version이 맞지 않으면 409 (그사이 다른 사람이 바꿈)
 */
@RestController
class ItineraryController(private val service: ItineraryService) {

    @GetMapping("/api/trips/{tripId}/itinerary")
    fun list(user: AuthUser, @PathVariable tripId: Long): List<ItineraryItemResponse> =
        service.list(tripId, user.id).map { it.toResponse() }

    @PostMapping("/api/trips/{tripId}/itinerary")
    @ResponseStatus(HttpStatus.CREATED)
    fun add(user: AuthUser, @PathVariable tripId: Long, @Valid @RequestBody req: AddItineraryRequest): ItineraryItemResponse =
        service.add(
            tripId, user.id,
            AddItineraryCommand(
                req.placeId, req.title, req.dayDate,
                req.place?.let { AddPlaceCommand(it.name, it.address, null, it.category, lat = it.lat, lng = it.lng, googlePlaceId = it.googlePlaceId) },
            ),
        ).toResponse()

    @PutMapping("/api/itinerary/{id}/position")
    fun move(user: AuthUser, @PathVariable id: Long, @RequestBody req: MoveItineraryRequest): List<ItineraryItemResponse> =
        service.move(id, user.id, req.version, req.dayDate, req.afterItemId).map { it.toResponse() }

    @PutMapping("/api/itinerary/{id}")
    fun update(user: AuthUser, @PathVariable id: Long, @Valid @RequestBody req: ItineraryDetailsRequest): ItineraryItemResponse =
        service.updateDetails(
            id, user.id,
            ItineraryDetailsCommand(req.version, req.startTime?.ifBlank { null }?.let(LocalTime::parse), req.memo, req.title),
        ).toResponse()

    @PutMapping("/api/itinerary/{id}/location")
    fun updateLocation(user: AuthUser, @PathVariable id: Long, @Valid @RequestBody req: ItineraryLocationRequest): ItineraryItemResponse {
        val location = if (req.lat != null && req.lng != null) ItineraryLocation(req.lat, req.lng, req.address) else null
        return service.updateLocation(id, user.id, req.version, location).toResponse()
    }

    @DeleteMapping("/api/itinerary/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    fun delete(user: AuthUser, @PathVariable id: Long) = service.delete(id, user.id)
}

private val HH_MM = DateTimeFormatter.ofPattern("HH:mm")

private fun ItineraryItem.toResponse() = ItineraryItemResponse(
    id = id,
    dayDate = dayDate,
    sortOrder = sortOrder,
    startTime = startTime?.format(HH_MM),
    memo = memo,
    title = title,
    version = version,
    place = place?.let { ItineraryPlaceResponse(it.id, it.name, it.address, it.localAddress, it.mapUrl, it.category, it.lat, it.lng, it.googlePlaceId, it.emoji) },
    location = location?.let { ItineraryLocationResponse(it.lat, it.lng, it.address) },
)
