package dev.kimchongmu.api.itinerary

import com.fasterxml.jackson.databind.ObjectMapper
import dev.kimchongmu.api.auth.SESSION_COOKIE
import dev.kimchongmu.api.auth.SessionTokens
import dev.kimchongmu.api.user.UserRepository
import jakarta.servlet.http.Cookie
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.testcontainers.service.connection.ServiceConnection
import org.springframework.http.MediaType
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.ResultActionsDsl
import org.springframework.test.web.servlet.delete
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import org.springframework.test.web.servlet.put
import org.testcontainers.containers.PostgreSQLContainer
import org.testcontainers.junit.jupiter.Container
import org.testcontainers.junit.jupiter.Testcontainers
import java.util.UUID
import java.util.concurrent.CyclicBarrier
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import kotlin.test.assertEquals

/** 일정 추가 → 옮기기 → 시간·메모 → 빼기, 그리고 동시 편집을 진짜 DB로 검증한다. */
@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class ItineraryFlowTest(
    @Autowired private val mockMvc: MockMvc,
    @Autowired private val users: UserRepository,
    @Autowired private val tokens: SessionTokens,
    @Autowired private val json: ObjectMapper,
    @Autowired private val jdbc: JdbcTemplate,
) {
    companion object {
        @Container
        @ServiceConnection
        @JvmStatic
        val postgres = PostgreSQLContainer("postgres:16-alpine")

        const val DAY1 = "2027-01-10"
        const val DAY2 = "2027-01-11"
        const val DAY3 = "2027-01-12"
    }

    private fun loginAs(nickname: String): Cookie {
        val user = users.upsertByKakaoId("k-${UUID.randomUUID()}", nickname, null)
        return Cookie(SESSION_COOKIE, tokens.issue(user.id))
    }

    private fun readMap(body: String) = json.readValue(body, Map::class.java)
    private fun readList(body: String) = json.readValue(body, List::class.java).map { it as Map<*, *> }
    private fun Map<*, *>.long(key: String) = (this[key] as Number).toLong()

    private data class Trip(val id: Long, val organizer: Cookie, val friend: Cookie)

    /** 1월 10~12일 홍콩 여행 + 친구 1명 */
    private fun trip(dates: Boolean = true): Trip {
        val organizer = loginAs("총무")
        val body = if (dates) """{"title":"홍콩","startDate":"$DAY1","endDate":"$DAY3"}""" else """{"title":"홍콩"}"""
        val trip = readMap(
            mockMvc.post("/api/trips") { cookie(organizer); contentType = MediaType.APPLICATION_JSON; content = body }
                .andReturn().response.contentAsString,
        )
        val friend = loginAs("친구")
        mockMvc.post("/api/invites/${trip["inviteCode"]}/join") { cookie(friend) }
        return Trip(trip.long("id"), organizer, friend)
    }

    /** 후보를 올리고 총무가 확정한 장소 */
    private fun confirmedPlace(t: Trip, name: String, coords: String = ""): Long {
        val place = readMap(
            mockMvc.post("/api/trips/${t.id}/places") {
                cookie(t.friend); contentType = MediaType.APPLICATION_JSON; content = """{"name":"$name"$coords}"""
            }.andReturn().response.contentAsString,
        )
        mockMvc.post("/api/places/${place["id"]}/confirm") { cookie(t.organizer) }.andExpect { status { isOk() } }
        return place.long("id")
    }

    private fun add(t: Trip, who: Cookie, body: String): ResultActionsDsl =
        mockMvc.post("/api/trips/${t.id}/itinerary") { cookie(who); contentType = MediaType.APPLICATION_JSON; content = body }

    private fun addPlace(t: Trip, placeId: Long, day: String = DAY1): Map<*, *> =
        readMap(add(t, t.friend, """{"placeId":$placeId,"dayDate":"$day"}""").andExpect { status { isCreated() } }.andReturn().response.contentAsString)

    private fun list(t: Trip): List<Map<*, *>> =
        readList(mockMvc.get("/api/trips/${t.id}/itinerary") { cookie(t.friend) }.andReturn().response.contentAsString)

    /** 날짜별 일정 이름을 순서대로: {"2027-01-10": ["딤섬", "피크"]} */
    private fun names(t: Trip): Map<String, List<String>> =
        list(t).groupBy({ it["dayDate"] as String }, { (it["place"] as Map<*, *>?)?.get("name") as String? ?: it["title"] as String })

    private fun move(who: Cookie, itemId: Long, version: Int, day: String, after: Long?): ResultActionsDsl =
        mockMvc.put("/api/itinerary/$itemId/position") {
            cookie(who); contentType = MediaType.APPLICATION_JSON
            content = """{"version":$version,"dayDate":"$day","afterItemId":${after ?: "null"}}"""
        }

    @Test
    fun `확정된 장소와 직접 적은 일정을 날짜별로 넣으면 그날 맨 뒤에 붙는다`() {
        val t = trip()
        val dimsum = confirmedPlace(t, "딤섬집")
        val peak = confirmedPlace(t, "빅토리아 피크")

        addPlace(t, dimsum)
        add(t, t.organizer, """{"title":"공항 이동","dayDate":"$DAY1"}""").andExpect {
            status { isCreated() }
            jsonPath("$.title") { value("공항 이동") }
            jsonPath("$.place") { doesNotExist() }
            jsonPath("$.version") { value(0) }
        }
        addPlace(t, peak, DAY2)

        assertEquals(mapOf(DAY1 to listOf("딤섬집", "공항 이동"), DAY2 to listOf("빅토리아 피크")), names(t))
    }

    @Test
    fun `지도에서 찾은 새 장소는 멤버도 바로 일정에 넣고, 확정된 장소로 함께 생긴다`() {
        val t = trip()
        add(t, t.friend, """{"dayDate":"$DAY2","place":{"name":"스타의 거리","address":"홍콩 침사추이","lat":22.293,"lng":114.172,"googlePlaceId":"g-avenue","category":"sight"}}""")
            .andExpect {
                status { isCreated() }
                jsonPath("$.dayDate") { value(DAY2) }
                jsonPath("$.place.name") { value("스타의 거리") }
                jsonPath("$.place.lat") { value(22.293) }
                jsonPath("$.place.googlePlaceId") { value("g-avenue") }
            }
        mockMvc.get("/api/trips/${t.id}/places") { cookie(t.organizer) }.andExpect {
            jsonPath("$[0].name") { value("스타의 거리") }
            jsonPath("$[0].status") { value("confirmed") }
        }
        // 이름 없는 장소, 여행 기간 밖은 막는다 (장소도 만들어지지 않는다)
        add(t, t.friend, """{"dayDate":"$DAY1","place":{"name":" "}}""").andExpect { status { isBadRequest() } }
        add(t, t.friend, """{"dayDate":"2030-01-01","place":{"name":"먼 곳"}}""").andExpect { status { is4xxClientError() } }
        mockMvc.get("/api/trips/${t.id}/places") { cookie(t.organizer) }.andExpect { jsonPath("$.length()") { value(1) } }
    }

    @Test
    fun `직접 적은 일정에 지도 위치를 붙이고 뗀다 (장소는 새로 생기지 않는다)`() {
        val t = trip()
        val item = readMap(add(t, t.friend, """{"title":"호텔 체크인","dayDate":"$DAY1"}""").andReturn().response.contentAsString)
        val id = item.long("id")
        fun locate(body: String) = mockMvc.put("/api/itinerary/$id/location") {
            cookie(t.organizer); contentType = MediaType.APPLICATION_JSON; content = body
        }

        locate("""{"version":0,"lat":22.3,"lng":114.17,"address":"홍콩 침사추이 1"}""").andExpect {
            status { isOk() }
            jsonPath("$.title") { value("호텔 체크인") }
            jsonPath("$.place") { doesNotExist() }
            jsonPath("$.location.lat") { value(22.3) }
            jsonPath("$.location.address") { value("홍콩 침사추이 1") }
            jsonPath("$.version") { value(1) }
        }
        mockMvc.get("/api/trips/${t.id}/places") { cookie(t.organizer) }.andExpect { jsonPath("$.length()") { value(0) } }
        // 예전 version이면 409, 범위 밖 좌표는 400
        locate("""{"version":0,"lat":1,"lng":1}""").andExpect { status { isConflict() } }
        locate("""{"version":1,"lat":100,"lng":1}""").andExpect { status { isBadRequest() } }
        // 시간·메모를 고쳐도 위치는 남는다
        mockMvc.put("/api/itinerary/$id") {
            cookie(t.friend); contentType = MediaType.APPLICATION_JSON; content = """{"version":1,"title":"호텔 체크인","memo":"3시부터"}"""
        }.andExpect { status { isOk() }; jsonPath("$.location.lng") { value(114.17) } }
        // 떼기
        locate("""{"version":2}""").andExpect { status { isOk() }; jsonPath("$.location") { doesNotExist() } }

        // 장소 일정은 장소의 위치를 쓴다
        val placeItem = addPlace(t, confirmedPlace(t, "딤섬집"))
        mockMvc.put("/api/itinerary/${placeItem.long("id")}/location") {
            cookie(t.friend); contentType = MediaType.APPLICATION_JSON; content = """{"version":0,"lat":1,"lng":1}"""
        }.andExpect { status { isBadRequest() } }
    }

    @Test
    fun `일정의 장소에는 좌표가 같이 온다 (동선 지도용)`() {
        val t = trip()
        addPlace(t, confirmedPlace(t, "딤섬집", ""","lat":22.29,"lng":114.17"""))
        addPlace(t, confirmedPlace(t, "직접 적은 곳"))
        val (withCoords, without) = list(t).map { it["place"] as Map<*, *> }
        assertEquals(22.29, withCoords["lat"])
        assertEquals(114.17, withCoords["lng"])
        assertEquals(null, without["lat"])
    }

    @Test
    fun `넣을 수 없는 경우 - 후보 상태, 이미 넣은 장소, 기간 밖 날짜, 이름 없는 일정, 날짜 없는 여행`() {
        val t = trip()
        val candidate = readMap(
            mockMvc.post("/api/trips/${t.id}/places") {
                cookie(t.friend); contentType = MediaType.APPLICATION_JSON; content = """{"name":"아직 후보"}"""
            }.andReturn().response.contentAsString,
        ).long("id")
        add(t, t.friend, """{"placeId":$candidate,"dayDate":"$DAY1"}""").andExpect { status { isConflict() } }

        val dimsum = confirmedPlace(t, "딤섬집")
        addPlace(t, dimsum)
        add(t, t.friend, """{"placeId":$dimsum,"dayDate":"$DAY2"}""").andExpect { status { isConflict() } }

        add(t, t.friend, """{"title":"공항","dayDate":"2027-01-13"}""").andExpect { status { isBadRequest() } }
        add(t, t.friend, """{"title":"  ","dayDate":"$DAY1"}""").andExpect { status { isBadRequest() } }

        val noDates = trip(dates = false)
        add(noDates, noDates.friend, """{"title":"공항","dayDate":"$DAY1"}""").andExpect { status { isConflict() } }
    }

    @Test
    fun `옮기기 - 같은 날 순서 바꾸기, 다른 날로 옮기기, 맨 앞으로`() {
        val t = trip()
        val (a, b, c) = listOf("A", "B", "C").map { addPlace(t, confirmedPlace(t, it)) }

        // C를 A 다음으로 → A, C, B
        move(t.friend, c.long("id"), 0, DAY1, a.long("id")).andExpect {
            status { isOk() }
            jsonPath("$.length()") { value(3) } // 일정 전체를 돌려준다
        }
        assertEquals(listOf("A", "C", "B"), names(t)[DAY1])

        // A를 둘째 날로 → 첫날 C, B / 둘째 날 A
        move(t.friend, a.long("id"), 0, DAY2, null).andExpect { status { isOk() } }
        assertEquals(mapOf(DAY1 to listOf("C", "B"), DAY2 to listOf("A")), names(t))

        // B를 첫날 맨 앞으로 → B, C
        move(t.organizer, b.long("id"), 0, DAY1, null).andExpect { status { isOk() } }
        assertEquals(listOf("B", "C"), names(t)[DAY1])
        // 옮긴 항목만 version이 오른다
        assertEquals<Map<Any?, Any?>>(mapOf("A" to 1, "B" to 1, "C" to 1), list(t).associate { (it["place"] as Map<*, *>)["name"] to it["version"] })
    }

    @Test
    fun `낡은 version으로 고치거나 옮기면 409, 최신 version이면 된다`() {
        val t = trip()
        val item = addPlace(t, confirmedPlace(t, "딤섬집"))
        val other = addPlace(t, confirmedPlace(t, "피크"))
        val id = item.long("id")

        // 총무가 먼저 시간을 정했다 (version 0 → 1)
        mockMvc.put("/api/itinerary/$id") {
            cookie(t.organizer); contentType = MediaType.APPLICATION_JSON
            content = """{"version":0,"startTime":"09:30","memo":"예약 없이 줄 서기"}"""
        }.andExpect {
            status { isOk() }
            jsonPath("$.startTime") { value("09:30") }
            jsonPath("$.memo") { value("예약 없이 줄 서기") }
            jsonPath("$.version") { value(1) }
        }
        // 친구는 version 0인 화면을 보고 있었다 → 409
        mockMvc.put("/api/itinerary/$id") {
            cookie(t.friend); contentType = MediaType.APPLICATION_JSON; content = """{"version":0,"startTime":"10:00"}"""
        }.andExpect { status { isConflict() } }
        move(t.friend, id, 0, DAY2, null).andExpect { status { isConflict() } }

        // 다시 불러온 최신 version(1)으로는 된다
        move(t.friend, id, 1, DAY1, other.long("id")).andExpect { status { isOk() } }
        assertEquals(listOf("피크", "딤섬집"), names(t)[DAY1])

        // 기준 항목이 그사이 다른 날로 옮겨졌으면 409 (의도한 자리를 알 수 없음)
        move(t.organizer, other.long("id"), 0, DAY3, null).andExpect { status { isOk() } }
        move(t.friend, id, 2, DAY1, other.long("id")).andExpect { status { isConflict() } }

        // 잘못된 시간 형식은 400
        mockMvc.put("/api/itinerary/$id") {
            cookie(t.friend); contentType = MediaType.APPLICATION_JSON; content = """{"version":2,"startTime":"25:00"}"""
        }.andExpect { status { isBadRequest() } }
    }

    @Test
    fun `여러 사람이 동시에 순서를 바꿔도 순서가 깨지지 않는다`() {
        val t = trip()
        val ids = (1..6).map { addPlace(t, confirmedPlace(t, "장소$it")).long("id") }
        val days = listOf(DAY1, DAY2, DAY3)

        // 라운드마다 6명이 "동시에" 각자 맡은 항목을 같은 날 맨 앞으로 옮기고, 라운드가 끝날 때마다 순서를 검사한다.
        // 잠금 없이 순서를 다시 매기면, 각자 본 그날 목록이 달라 서로의 sort_order를 덮어써 같은 번호가 생긴다.
        // (마지막 상태만 보면 안 된다: 그날 다음 옮기기가 순서를 처음부터 다시 매겨 흔적을 지운다)
        val pool = Executors.newFixedThreadPool(ids.size)
        repeat(9) { round ->
            val barrier = CyclicBarrier(ids.size)
            val day = days[round % days.size]
            ids.mapIndexed { worker, id ->
                pool.submit {
                    val version = jdbc.queryForObject("SELECT version FROM itinerary_items WHERE id = ?", Int::class.java, id)!!
                    barrier.await()
                    move(if (worker % 2 == 0) t.friend else t.organizer, id, version, day, null)
                        .andExpect { status { isOk() } } // 각자 다른 항목이라 version 충돌은 없다
                }
            }.forEach { it.get(30, TimeUnit.SECONDS) }
            assertContiguousOrder(t.id, "라운드 ${round + 1}")
        }
        pool.shutdown()

        assertEquals(6, list(t).size, "항목이 사라지거나 늘지 않는다")
    }

    /** 날마다 sort_order가 0, 1, 2 … 로 빈틈·중복 없이 매겨져 있어야 한다 */
    private fun assertContiguousOrder(tripId: Long, label: String) {
        jdbc.queryForList(
            "SELECT day_date::text AS day, array_agg(sort_order ORDER BY sort_order)::text AS orders FROM itinerary_items WHERE trip_id = ? GROUP BY day_date",
            tripId,
        ).forEach { row ->
            val got = (row["orders"] as String).trim('{', '}').split(",").map { it.toInt() }
            assertEquals(got.indices.toList(), got, "$label: ${row["day"]}의 순서")
        }
    }

    @Test
    fun `확정을 풀면 일정에서도 빠지고, 일정에서 빼도 장소는 확정 상태로 남는다`() {
        val t = trip()
        val dimsum = confirmedPlace(t, "딤섬집")
        val peak = confirmedPlace(t, "피크")
        addPlace(t, dimsum)
        val peakItem = addPlace(t, peak)

        mockMvc.post("/api/places/$dimsum/reopen") { cookie(t.organizer) }.andExpect { status { isOk() } }
        assertEquals(listOf("피크"), names(t)[DAY1])

        mockMvc.delete("/api/itinerary/${peakItem["id"]}") { cookie(t.friend) }.andExpect { status { isNoContent() } }
        assertEquals(emptyMap(), names(t))
        mockMvc.get("/api/trips/${t.id}/places") { cookie(t.friend) }.andExpect {
            jsonPath("$[?(@.name == '피크')].status") { value("confirmed") }
        }
    }

    @Test
    fun `여행 멤버가 아니면 일정을 보거나 고칠 수 없다 (404)`() {
        val t = trip()
        val item = addPlace(t, confirmedPlace(t, "딤섬집"))
        val stranger = loginAs("모르는 사람")

        mockMvc.get("/api/trips/${t.id}/itinerary") { cookie(stranger) }.andExpect { status { isNotFound() } }
        add(t, stranger, """{"title":"몰래","dayDate":"$DAY1"}""").andExpect { status { isNotFound() } }
        move(stranger, item.long("id"), 0, DAY2, null).andExpect { status { isNotFound() } }
        mockMvc.delete("/api/itinerary/${item["id"]}") { cookie(stranger) }.andExpect { status { isNotFound() } }
    }

    @Test
    fun `여행 날짜는 총무만 바꾸고, 줄인 기간 밖에 일정이 있으면 409`() {
        val noDates = trip(dates = false)
        mockMvc.put("/api/trips/${noDates.id}/dates") {
            cookie(noDates.friend); contentType = MediaType.APPLICATION_JSON; content = """{"startDate":"$DAY1","endDate":"$DAY2"}"""
        }.andExpect { status { isForbidden() } }
        mockMvc.put("/api/trips/${noDates.id}/dates") {
            cookie(noDates.organizer); contentType = MediaType.APPLICATION_JSON; content = """{"startDate":"$DAY2","endDate":"$DAY1"}"""
        }.andExpect { status { isBadRequest() } }
        mockMvc.put("/api/trips/${noDates.id}/dates") {
            cookie(noDates.organizer); contentType = MediaType.APPLICATION_JSON; content = """{"startDate":"$DAY1","endDate":"$DAY2"}"""
        }.andExpect {
            status { isOk() }
            jsonPath("$.startDate") { value(DAY1) }
        }
        // 날짜를 정하자 일정을 넣을 수 있다
        add(noDates, noDates.friend, """{"title":"공항 이동","dayDate":"$DAY2"}""").andExpect { status { isCreated() } }

        // 둘째 날에 일정이 있으니 첫날 하루로 줄일 수 없다
        mockMvc.put("/api/trips/${noDates.id}/dates") {
            cookie(noDates.organizer); contentType = MediaType.APPLICATION_JSON; content = """{"startDate":"$DAY1","endDate":"$DAY1"}"""
        }.andExpect { status { isConflict() } }
    }
}
