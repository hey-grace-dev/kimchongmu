package dev.kimchongmu.api.trip

import dev.kimchongmu.api.auth.AuthUser
import dev.kimchongmu.api.geo.GeoService
import jakarta.validation.Valid
import jakarta.validation.constraints.NotBlank
import jakarta.validation.constraints.Pattern
import jakarta.validation.constraints.Size
import org.springframework.http.CacheControl
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.multipart.MultipartFile
import java.time.Duration
import java.time.LocalDate

/** 여행 만들기 요청. @Valid가 붙으면 규칙에 안 맞을 때 컨트롤러에 들어오기 전에 400을 돌려준다. */
data class CreateTripRequest(
    @field:NotBlank(message = "여행 이름을 입력해 주세요")
    @field:Size(max = 100)
    val title: String,
    @field:Size(max = 100)
    val city: String? = null,
    val startDate: LocalDate? = null,
    val endDate: LocalDate? = null,
    @field:Pattern(regexp = "[A-Z]{3}", message = "통화는 KRW처럼 영문 대문자 3자리예요")
    val baseCurrency: String = "KRW",
    /** 목적지를 검색해서 골랐을 때의 좌표·나라 */
    val lat: Double? = null,
    val lng: Double? = null,
    val countryCode: String? = null,
)

data class UpdateTripDatesRequest(val startDate: LocalDate, val endDate: LocalDate)

/** 목적지 바꾸기. 검색으로 고르면 좌표·나라도 함께, 직접 적으면 이름만 (좌표·나라는 지운다) */
data class UpdateTripDestinationRequest(
    @field:Size(max = 100)
    val city: String? = null,
    val lat: Double? = null,
    val lng: Double? = null,
    val countryCode: String? = null,
)

data class MemberResponse(val id: Long, val nickname: String, val avatarUrl: String?, val role: String)

data class TripResponse(
    val id: Long,
    val title: String,
    val city: String?,
    val startDate: LocalDate?,
    val endDate: LocalDate?,
    val baseCurrency: String,
    val inviteCode: String,
    val lat: Double?,
    val lng: Double?,
    val countryCode: String?,
    /** 목적지 나라의 통화 (HK → HKD). 지출 기록할 때 기본 통화로 쓴다 */
    val localCurrency: String?,
    val myRole: String,
    val members: List<MemberResponse>,
    /** 표지 사진 주소. 없으면 null (화면은 기본 남색) */
    val coverUrl: String?,
)

data class TripSummaryResponse(
    val id: Long,
    val title: String,
    val city: String?,
    val startDate: LocalDate?,
    val endDate: LocalDate?,
    val myRole: String,
    val memberCount: Int,
    /** 내 여행 목록에서 바로 친구를 초대할 수 있게 (멤버라면 누구나 여행 화면에서도 보는 코드다) */
    val inviteCode: String,
    val coverUrl: String?,
)

data class MemoryStopResponse(val name: String, val emoji: String?, val category: String?, val isPlace: Boolean)

/** 지난 여행 기록: 여행마다 다녀온 일정 (날짜·순서대로) */
data class TripMemoryResponse(val tripId: Long, val stops: List<MemoryStopResponse>)

@RestController
@RequestMapping("/api/trips")
class TripController(private val service: TripService, private val covers: TripCoverService) {

    /** 여행 만들기. 만든 사람이 총무가 된다. */
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    fun create(user: AuthUser, @Valid @RequestBody req: CreateTripRequest): TripResponse =
        service.create(
            user.id,
            CreateTripCommand(req.title, req.city, req.startDate, req.endDate, req.baseCurrency, req.lat, req.lng, req.countryCode),
        ).toResponse()

    /** 내가 속한 여행 목록 */
    @GetMapping
    fun myTrips(user: AuthUser): List<TripSummaryResponse> =
        service.myTrips(user.id).map {
            TripSummaryResponse(
                it.trip.id, it.trip.title, it.trip.city, it.trip.startDate, it.trip.endDate, it.myRole, it.memberCount,
                it.trip.inviteCode, it.trip.coverUrl(),
            )
        }

    /** 내 여행들의 일정 기록 (날짜가 있는 여행만). 지난 여행 화면에서 쓴다 */
    @GetMapping("/memories")
    fun memories(user: AuthUser): List<TripMemoryResponse> =
        service.memories(user.id).map { (tripId, stops) ->
            TripMemoryResponse(tripId, stops.map { MemoryStopResponse(it.name, it.emoji, it.category, it.isPlace) })
        }

    /** 총무: 표지 사진 올리기·바꾸기 (multipart, 필드 이름 "file") */
    @PostMapping("/{id}/cover", consumes = [MediaType.MULTIPART_FORM_DATA_VALUE])
    fun setCover(user: AuthUser, @PathVariable id: Long, @RequestParam("file") file: MultipartFile): TripResponse {
        covers.set(id, user.id, file.bytes)
        return service.detail(id, user.id).toResponse()
    }

    /** 총무: 표지 사진 지우기 (기본 남색으로) */
    @DeleteMapping("/{id}/cover")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    fun removeCover(user: AuthUser, @PathVariable id: Long) = covers.remove(id, user.id)

    /** 표지 사진 보기 (멤버만). 주소에 사진마다 다른 v=가 붙어 오래 들고 있어도 된다 */
    @GetMapping("/{id}/cover")
    fun cover(user: AuthUser, @PathVariable id: Long): ResponseEntity<ByteArray> {
        val (mime, content) = covers.get(id, user.id)
        return ResponseEntity.ok()
            .contentType(MediaType.parseMediaType(mime))
            .header("X-Content-Type-Options", "nosniff")
            .cacheControl(CacheControl.maxAge(Duration.ofDays(30)).cachePrivate())
            .body(content)
    }

    /** 여행 상세 (멤버만) */
    @GetMapping("/{id}")
    fun detail(user: AuthUser, @PathVariable id: Long): TripResponse = service.detail(id, user.id).toResponse()

    /** 총무: 여행 삭제 (모두에게서 사라진다) */
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    fun delete(user: AuthUser, @PathVariable id: Long) = service.delete(id, user.id)

    /** 멤버: 여행에서 나가기 (내 목록에서만 사라진다) */
    @DeleteMapping("/{id}/members/me")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    fun leave(user: AuthUser, @PathVariable id: Long) = service.leave(id, user.id)

    /** 총무: 여행 날짜 정하기·바꾸기 */
    @PutMapping("/{id}/dates")
    fun updateDates(user: AuthUser, @PathVariable id: Long, @RequestBody req: UpdateTripDatesRequest): TripResponse =
        service.updateDates(id, user.id, req.startDate, req.endDate).toResponse()

    /** 총무: 목적지 바꾸기 (추천 장소·지도 가운데가 따라 바뀐다) */
    @PutMapping("/{id}/destination")
    fun updateDestination(user: AuthUser, @PathVariable id: Long, @Valid @RequestBody req: UpdateTripDestinationRequest): TripResponse =
        service.updateDestination(id, user.id, req.city, req.lat, req.lng, req.countryCode).toResponse()
}

private fun TripDetail.toResponse() = TripResponse(
    id = trip.id,
    title = trip.title,
    city = trip.city,
    startDate = trip.startDate,
    endDate = trip.endDate,
    baseCurrency = trip.baseCurrency,
    inviteCode = trip.inviteCode,
    lat = trip.lat,
    lng = trip.lng,
    countryCode = trip.countryCode,
    localCurrency = GeoService.currencyOf(trip.countryCode),
    myRole = myRole,
    members = members.map { MemberResponse(it.userId, it.nickname, it.avatarUrl, it.role) },
    coverUrl = trip.coverUrl(),
)
