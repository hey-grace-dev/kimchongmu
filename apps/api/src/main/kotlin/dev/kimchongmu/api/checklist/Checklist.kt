package dev.kimchongmu.api.checklist

import dev.kimchongmu.api.auth.AuthUser
import dev.kimchongmu.api.common.BadRequestException
import dev.kimchongmu.api.common.ForbiddenException
import dev.kimchongmu.api.common.NotFoundException
import dev.kimchongmu.api.realtime.TripEvent
import dev.kimchongmu.api.trip.ROLE_ORGANIZER
import dev.kimchongmu.api.trip.TripRepository
import jakarta.validation.Valid
import jakarta.validation.constraints.NotBlank
import jakarta.validation.constraints.Size
import org.springframework.context.ApplicationEventPublisher
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.core.RowMapper
import org.springframework.stereotype.Repository
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController

data class ChecklistItem(
    val id: Long,
    val tripId: Long,
    /** null = 공용 준비물 */
    val ownerId: Long?,
    val title: String,
    val done: Boolean,
    val doneByNickname: String?,
    val createdBy: Long,
)

@Repository
class ChecklistRepository(private val jdbc: JdbcTemplate) {
    private val mapper = RowMapper { rs, _ ->
        ChecklistItem(
            id = rs.getLong("id"),
            tripId = rs.getLong("trip_id"),
            ownerId = (rs.getObject("owner_id") as Number?)?.toLong(),
            title = rs.getString("title"),
            done = rs.getBoolean("done"),
            doneByNickname = rs.getString("done_by_nickname"),
            createdBy = rs.getLong("created_by"),
        )
    }
    private val select = "SELECT c.*, u.nickname AS done_by_nickname FROM checklist_items c LEFT JOIN users u ON u.id = c.done_by"

    /** 공용 + 내 것만. 다른 사람의 개인 준비물은 처음부터 읽지 않는다 */
    fun listVisible(tripId: Long, userId: Long): List<ChecklistItem> =
        jdbc.query("$select WHERE c.trip_id = ? AND (c.owner_id IS NULL OR c.owner_id = ?) ORDER BY c.created_at, c.id", mapper, tripId, userId)

    fun findById(id: Long): ChecklistItem? = jdbc.query("$select WHERE c.id = ?", mapper, id).firstOrNull()

    fun count(tripId: Long, ownerId: Long?): Int =
        jdbc.queryForObject(
            "SELECT COUNT(*) FROM checklist_items WHERE trip_id = ? AND owner_id IS NOT DISTINCT FROM ?",
            Int::class.java, tripId, ownerId,
        ) ?: 0

    fun insert(tripId: Long, ownerId: Long?, title: String, createdBy: Long): Long =
        jdbc.queryForObject(
            "INSERT INTO checklist_items (trip_id, owner_id, title, created_by) VALUES (?, ?, ?, ?) RETURNING id",
            Long::class.java, tripId, ownerId, title, createdBy,
        )!!

    fun setDone(id: Long, done: Boolean, by: Long?) {
        jdbc.update("UPDATE checklist_items SET done = ?, done_by = ? WHERE id = ?", done, if (done) by else null, id)
    }

    fun delete(id: Long) {
        jdbc.update("DELETE FROM checklist_items WHERE id = ?", id)
    }
}

/**
 * 준비물 규칙
 * - 공용: 멤버 누구나 보고·추가·체크. 지우기는 만든 사람이나 총무만(예약·할 일과 같은 규칙). 바뀌면 실시간으로 알린다.
 * - 개인: 본인만 보고·체크·지우기. 다른 사람에게는 없는 것처럼 404. 실시간 알림도 보내지 않는다(남에게 알릴 이유가 없다).
 * - 목록 하나에 200개까지 (실수로 무한히 쌓이지 않게)
 */
@Service
class ChecklistService(
    private val repo: ChecklistRepository,
    private val trips: TripRepository,
    private val events: ApplicationEventPublisher,
) {
    fun list(tripId: Long, userId: Long): List<ChecklistItem> {
        requireMember(tripId, userId)
        return repo.listVisible(tripId, userId)
    }

    @Transactional
    fun add(tripId: Long, userId: Long, title: String, personal: Boolean): ChecklistItem {
        requireMember(tripId, userId)
        val owner = if (personal) userId else null
        val clean = title.trim()
        if (clean.isEmpty()) throw BadRequestException("준비물 이름을 입력해 주세요")
        if (repo.count(tripId, owner) >= MAX_ITEMS) throw BadRequestException("준비물은 ${MAX_ITEMS}개까지 넣을 수 있어요")
        val id = repo.insert(tripId, owner, clean, userId)
        if (!personal) changed(tripId)
        return repo.findById(id)!!
    }

    /** 추천 준비물 넣기. 이미 같은 이름이 있으면 건너뛴다(두 번 눌러도 두 벌이 되지 않게) */
    @Transactional
    fun addSuggested(tripId: Long, userId: Long, personal: Boolean): List<ChecklistItem> {
        requireMember(tripId, userId)
        val owner = if (personal) userId else null
        val existing = repo.listVisible(tripId, userId).filter { it.ownerId == owner }.map { it.title }.toSet()
        val toAdd = (if (personal) SUGGESTED_PERSONAL else SUGGESTED_SHARED).filter { it !in existing }
        toAdd.forEach { repo.insert(tripId, owner, it, userId) }
        if (!personal && toAdd.isNotEmpty()) changed(tripId)
        return repo.listVisible(tripId, userId)
    }

    @Transactional
    fun setDone(itemId: Long, userId: Long, done: Boolean): ChecklistItem {
        val item = findVisible(itemId, userId)
        if (item.done != done) {
            repo.setDone(itemId, done, userId)
            if (item.ownerId == null) changed(item.tripId)
        }
        return repo.findById(itemId)!!
    }

    @Transactional
    fun delete(itemId: Long, userId: Long) {
        val item = findVisible(itemId, userId)
        if (item.ownerId == null && item.createdBy != userId && trips.roleOf(item.tripId, userId) != ROLE_ORGANIZER) {
            throw ForbiddenException("만든 사람이나 총무만 지울 수 있어요")
        }
        repo.delete(itemId)
        if (item.ownerId == null) changed(item.tripId)
    }

    /** 여행 멤버가 볼 수 있는 준비물인지 (공용이거나 내 것). 아니면 없는 것처럼 404 */
    private fun findVisible(itemId: Long, userId: Long): ChecklistItem {
        val item = repo.findById(itemId) ?: throw NotFoundException("준비물을 찾을 수 없어요")
        val visible = trips.roleOf(item.tripId, userId) != null && (item.ownerId == null || item.ownerId == userId)
        if (!visible) throw NotFoundException("준비물을 찾을 수 없어요")
        return item
    }

    private fun requireMember(tripId: Long, userId: Long) {
        trips.roleOf(tripId, userId) ?: throw NotFoundException("여행을 찾을 수 없어요")
    }

    private fun changed(tripId: Long) = events.publishEvent(TripEvent(tripId, TripEvent.CHECKLIST_UPDATED, emptyMap()))

    companion object {
        const val MAX_ITEMS = 200

        /** 같이 쓰는 것 · 한 명만 챙기면 되는 것 */
        val SUGGESTED_SHARED = listOf("멀티 어댑터·멀티탭", "상비약 (소화제·진통제·밴드)", "여행자 보험 가입", "공항 가는 교통편 확인")

        /** 각자 챙기는 것 */
        val SUGGESTED_PERSONAL = listOf(
            "여권 (유효기간 6개월 이상)", "항공권·e티켓", "환전·트래블카드", "유심·eSIM",
            "휴대폰 충전기", "보조배터리", "세면도구", "옷·잠옷",
        )
    }
}

data class ChecklistItemRequest(
    @field:NotBlank(message = "준비물 이름을 입력해 주세요")
    @field:Size(max = 100)
    val title: String,
    val personal: Boolean = false,
)

data class SuggestedRequest(val personal: Boolean = false)
data class DoneRequest(val done: Boolean)

data class ChecklistItemResponse(
    val id: Long,
    val title: String,
    val personal: Boolean,
    val done: Boolean,
    /** 공용 준비물을 누가 챙겼는지 */
    val doneBy: String?,
    /** 지우기 메뉴를 보여줄지 (실제 권한 검사는 서버가 다시 한다) */
    val canDelete: Boolean,
)

/**
 * 준비물 API
 * - GET    /api/trips/{tripId}/checklist            공용 + 내 개인 준비물
 * - POST   /api/trips/{tripId}/checklist            추가 {title, personal}
 * - POST   /api/trips/{tripId}/checklist/suggested  추천 준비물 넣기 {personal}
 * - PUT    /api/checklist/{id}/done                 챙김·되돌리기 {done}
 * - DELETE /api/checklist/{id}                      지우기
 */
@RestController
class ChecklistController(private val service: ChecklistService, private val trips: TripRepository) {

    @GetMapping("/api/trips/{tripId}/checklist")
    fun list(user: AuthUser, @PathVariable tripId: Long): List<ChecklistItemResponse> {
        val items = service.list(tripId, user.id)
        val organizer = trips.roleOf(tripId, user.id) == ROLE_ORGANIZER
        return items.map { it.toResponse(user.id, organizer) }
    }

    @PostMapping("/api/trips/{tripId}/checklist")
    @ResponseStatus(HttpStatus.CREATED)
    fun add(user: AuthUser, @PathVariable tripId: Long, @Valid @RequestBody req: ChecklistItemRequest) =
        service.add(tripId, user.id, req.title, req.personal).toResponse(user.id, organizer = false)

    @PostMapping("/api/trips/{tripId}/checklist/suggested")
    fun addSuggested(user: AuthUser, @PathVariable tripId: Long, @RequestBody req: SuggestedRequest): List<ChecklistItemResponse> {
        val organizer = trips.roleOf(tripId, user.id) == ROLE_ORGANIZER
        return service.addSuggested(tripId, user.id, req.personal).map { it.toResponse(user.id, organizer) }
    }

    @PutMapping("/api/checklist/{id}/done")
    fun setDone(user: AuthUser, @PathVariable id: Long, @RequestBody req: DoneRequest): ChecklistItemResponse {
        val item = service.setDone(id, user.id, req.done)
        return item.toResponse(user.id, trips.roleOf(item.tripId, user.id) == ROLE_ORGANIZER)
    }

    @DeleteMapping("/api/checklist/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    fun delete(user: AuthUser, @PathVariable id: Long) = service.delete(id, user.id)
}

private fun ChecklistItem.toResponse(me: Long, organizer: Boolean) = ChecklistItemResponse(
    id = id,
    title = title,
    personal = ownerId != null,
    done = done,
    doneBy = doneByNickname.takeIf { ownerId == null && done },
    canDelete = ownerId == me || createdBy == me || organizer,
)
