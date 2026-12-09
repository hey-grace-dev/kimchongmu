package dev.kimchongmu.api.demo

import dev.kimchongmu.api.auth.AuthProperties
import dev.kimchongmu.api.auth.SESSION_COOKIE
import dev.kimchongmu.api.auth.SessionTokens
import dev.kimchongmu.api.booking.BOOKING_DONE
import dev.kimchongmu.api.booking.BookingFields
import dev.kimchongmu.api.booking.BookingService
import dev.kimchongmu.api.checklist.ChecklistService
import dev.kimchongmu.api.common.ForbiddenException
import dev.kimchongmu.api.expense.CreateExpenseCommand
import dev.kimchongmu.api.expense.ExpenseService
import dev.kimchongmu.api.itinerary.AddItineraryCommand
import dev.kimchongmu.api.itinerary.ItineraryDetailsCommand
import dev.kimchongmu.api.itinerary.ItineraryService
import dev.kimchongmu.api.place.AddPlaceCommand
import dev.kimchongmu.api.place.PlaceService
import dev.kimchongmu.api.place.STATUS_CONFIRMED
import dev.kimchongmu.api.trip.CreateTripCommand
import dev.kimchongmu.api.trip.TripRepository
import dev.kimchongmu.api.trip.TripService
import dev.kimchongmu.api.user.UserRepository
import org.slf4j.LoggerFactory
import org.springframework.beans.factory.annotation.Value
import org.springframework.dao.DataAccessException
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseCookie
import org.springframework.http.ResponseEntity
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestHeader
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController
import java.math.BigDecimal
import java.time.Clock
import java.time.Duration
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.util.UUID

/** 데모 사용자는 kakao_id가 이것으로 시작한다 (실제 카카오 사용자·테스트 사용자와 섞이지 않게) */
const val DEMO_PREFIX = "demo:"

/** 데모 여행과 데모 사용자는 이만큼 지나면 지운다. 로그인 쿠키도 같은 시간 뒤에 사라진다 */
val DEMO_TTL: Duration = Duration.ofDays(1)

data class DemoResponse(val tripId: Long)

const val DEMO_HEADER = "X-Kimchongmu-Demo"
const val DEMO_HEADER_VALUE = "1"

@ResponseStatus(HttpStatus.TOO_MANY_REQUESTS)
class DemoLimitException : RuntimeException("오늘은 둘러보기를 많이 써서 쉬고 있어요. 내일 다시 와 주세요")

/**
 * 로그인 없이 둘러보기
 *
 * 채용 담당자나 처음 온 총무가 카카오 로그인 없이 안을 볼 수 있게 한다.
 * 누를 때마다 방문자 전용 데모 여행(오사카, 친구 3명, 후보·일정·할 일·지출이 채워진)을 새로 만들고
 * 방문자를 그 여행의 총무 "민지"로 로그인시킨다. 방문자끼리 데이터가 섞이지 않고, 마음껏 눌러 봐도 된다.
 *
 * - 하루가 지난 데모 여행·사용자는 다음 데모를 만들 때 지운다 (서버가 잠드는 무료 플랜이라 타이머 대신)
 * - 하루에 만들 수 있는 데모 수에 상한을 둔다 (자동으로 마구 눌러 DB를 채우는 것을 막기 위해)
 * - 장소에는 Google 장소 ID를 넣지 않는다 → 사진 대신 이모지가 보이고 Google 요금이 들지 않는다
 */
@RestController
class DemoController(
    private val demo: DemoService,
    private val tokens: SessionTokens,
    private val authProps: AuthProperties,
) {
    /**
     * 다른 사이트가 방문자 몰래 이 주소로 폼을 보내, 방문자를 자기 계정에서 데모 계정으로 바꿔 버리는 일(로그인 위조)을 막으려고
     * 우리 화면만 붙이는 헤더를 요구한다. 다른 사이트의 폼은 헤더를 못 붙이고, fetch로 붙이면 CORS 사전 확인에서 막힌다.
     */
    @PostMapping("/api/auth/demo")
    fun start(@RequestHeader(DEMO_HEADER, required = false) header: String?): ResponseEntity<DemoResponse> {
        if (header != DEMO_HEADER_VALUE) throw ForbiddenException("우리 화면에서만 시작할 수 있어요")
        val (userId, tripId) = demo.start()
        // 쿠키와 토큰 모두 하루만 (데모 데이터가 지워지는 시간과 같게)
        val cookie = ResponseCookie.from(SESSION_COOKIE, tokens.issue(userId, DEMO_TTL))
            .httpOnly(true).secure(authProps.secureCookie).sameSite("Lax").path("/").maxAge(DEMO_TTL).build()
        return ResponseEntity.ok().header(HttpHeaders.SET_COOKIE, cookie.toString()).body(DemoResponse(tripId))
    }
}

@Service
class DemoService(
    private val jdbc: JdbcTemplate,
    private val trips: TripRepository,
    private val seeder: DemoSeeder,
    @Value("\${app.demo.daily-limit:200}") private val dailyLimit: Int,
    private val clock: Clock = Clock.systemUTC(),
) {
    private val log = LoggerFactory.getLogger(javaClass)

    /** 오래된 데모를 지우고, 새 데모 여행을 만든다. (방문자 id, 여행 id) */
    fun start(): Pair<Long, Long> {
        cleanup()
        val today = jdbc.queryForObject(
            "SELECT count(*) FROM users WHERE kakao_id LIKE ? AND created_at > now() - interval '1 day'",
            Int::class.java,
            "$DEMO_PREFIX%:me",
        )!!
        if (today >= dailyLimit) throw DemoLimitException()
        return seeder.seed(LocalDate.now(clock.withZone(ZoneId.of("Asia/Seoul"))))
    }

    /**
     * 하루 지난 데모 정리. 여행을 지우면 후보·일정·지출 등은 DB가 함께 지운다(ON DELETE CASCADE).
     * 데모 사용자가 진짜 여행에 초대 링크로 들어가 흔적을 남겼으면 그 사용자는 지우지 않고 남긴다.
     */
    fun cleanup() {
        val oldTrips = jdbc.queryForList(
            """
            SELECT t.id FROM trips t JOIN users u ON u.id = t.created_by
            WHERE u.kakao_id LIKE ? AND t.created_at < now() - interval '1 day'
            """.trimIndent(),
            Long::class.java,
            "$DEMO_PREFIX%",
        )
        oldTrips.forEach(trips::delete)
        val oldUsers = jdbc.queryForList(
            "SELECT id FROM users WHERE kakao_id LIKE ? AND created_at < now() - interval '1 day'",
            Long::class.java,
            "$DEMO_PREFIX%",
        )
        for (id in oldUsers) {
            try {
                jdbc.update("DELETE FROM users WHERE id = ?", id)
            } catch (e: DataAccessException) {
                log.info("데모 사용자 {}는 다른 여행에 흔적이 있어 남겨 둔다", id)
            }
        }
    }
}

/** 데모 여행 채우기. 한 트랜잭션이라 중간에 실패하면 반쪽짜리 데모가 남지 않는다 */
@Service
class DemoSeeder(
    private val users: UserRepository,
    private val tripService: TripService,
    private val places: PlaceService,
    private val itinerary: ItineraryService,
    private val bookings: BookingService,
    private val checklist: ChecklistService,
    private val expenses: ExpenseService,
) {
    @Transactional
    fun seed(today: LocalDate): Pair<Long, Long> {
        val key = UUID.randomUUID().toString()
        val me = users.upsertByKakaoId("$DEMO_PREFIX$key:me", "민지", null).id
        val friends = listOf("지수", "수아", "하늘").mapIndexed { i, name ->
            users.upsertByKakaoId("$DEMO_PREFIX$key:f$i", name, null).id
        }
        val (jisu, sua, haneul) = friends
        val all = listOf(me) + friends

        val start = today.plusDays(20)
        val created = tripService.create(
            me,
            CreateTripCommand(
                title = "오사카 먹방 여행",
                city = "오사카",
                startDate = start,
                endDate = start.plusDays(3),
                baseCurrency = "KRW",
                lat = 34.6937,
                lng = 135.5023,
                countryCode = "JP",
            ),
        ).trip
        val trip = created.id
        friends.forEach { tripService.join(created.inviteCode, it) }

        // 후보와 투표. day가 있으면 확정하고 그날 일정에 넣는다 (시간 순서대로)
        data class Spot(val name: String, val emoji: String, val lat: Double, val lng: Double, val voters: List<Long>, val day: Int? = null, val time: String? = null)
        val spots = listOf(
            Spot("오사카성", "🏯", 34.6873, 135.5262, listOf(me, jisu, sua), 0, "10:00"),
            Spot("구로몬 시장", "🍣", 34.6654, 135.5066, listOf(me, sua, haneul), 0, "12:30"),
            Spot("도톤보리", "🦀", 34.6687, 135.5013, all, 0, "18:00"),
            Spot("우메다 공중정원", "🌇", 34.7053, 135.4896, listOf(jisu, haneul), 0, "20:30"),
            Spot("신세카이 쿠시카츠", "🍢", 34.6525, 135.5063, listOf(me, haneul), 1, "12:00"),
            Spot("유니버설 스튜디오 재팬", "🎢", 34.6654, 135.4323, listOf(jisu, sua, haneul)),
            Spot("나카자키초 카페 거리", "☕", 34.7068, 135.5051, listOf(sua)),
            Spot("아베노 하루카스 전망대", "🌃", 34.6457, 135.5133, listOf(jisu)),
        )
        for (s in spots) {
            val placeId = places.add(
                trip,
                me,
                AddPlaceCommand(name = s.name, address = null, mapUrl = null, category = null, lat = s.lat, lng = s.lng, emoji = s.emoji),
            ).place.id
            s.voters.forEach { places.vote(placeId, it, true) }
            if (s.day != null) {
                places.changeStatus(placeId, me, STATUS_CONFIRMED)
                val item = itinerary.add(trip, me, AddItineraryCommand(placeId = placeId, title = null, dayDate = start.plusDays(s.day.toLong())))
                itinerary.updateDetails(item.id, me, ItineraryDetailsCommand(item.version, s.time?.let(LocalTime::parse), null, null))
            }
        }
        val shopping = itinerary.add(trip, me, AddItineraryCommand(placeId = null, title = "난바 쇼핑", dayDate = start.plusDays(1)))
        itinerary.updateDetails(shopping.id, me, ItineraryDetailsCommand(shopping.version, LocalTime.of(15, 0), "드럭스토어 들르기", "난바 쇼핑"))

        // 예약·할 일: 담당을 나누고 일부는 끝낸 상태로
        fun booking(title: String, type: String, assignee: Long?, dueInDays: Long?, done: Boolean = false) {
            val id = bookings.create(trip, me, BookingFields(title, type, assignee, dueInDays?.let(today::plusDays), null)).booking.id
            if (done) bookings.setStatus(id, me, BOOKING_DONE)
        }
        booking("왕복 항공권 (각자)", "flight", null, null, done = true)
        booking("난바 호텔 3박", "stay", jisu, 5)
        booking("유니버설 스튜디오 입장권", "ticket", sua, 10)
        booking("간사이 공항 → 난바 라피트", "ticket", haneul, null, done = true)
        booking("환전하기", "etc", me, 15)

        // 준비물: 공용 몇 개(하나는 친구가 챙김) + 내 준비물
        checklist.add(trip, me, "멀티 어댑터", false)
        checklist.add(trip, me, "상비약", false)
        checklist.setDone(checklist.add(trip, sua, "보조 배터리", false).id, sua, true)
        checklist.add(trip, me, "여권", true)
        checklist.add(trip, me, "유심", true)

        // 지출: 엔화로, 넷이 똑같이 나눈다
        val rate = BigDecimal("9.1")
        listOf(
            Triple(me, "도톤보리 저녁", 18_400L),
            Triple(jisu, "오사카성 입장료", 2_400L),
            Triple(sua, "구로몬 시장 간식", 6_800L),
            Triple(me, "택시", 3_200L),
        ).forEach { (payer, title, amount) ->
            expenses.create(trip, me, CreateExpenseCommand(title, amount, "JPY", rate, payer, all, null))
        }
        return me to trip
    }
}
