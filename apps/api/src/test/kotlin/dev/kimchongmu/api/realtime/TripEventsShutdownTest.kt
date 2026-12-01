package dev.kimchongmu.api.realtime

import dev.kimchongmu.api.KimchongmuApiApplication
import dev.kimchongmu.api.auth.SESSION_COOKIE
import dev.kimchongmu.api.auth.SessionTokens
import dev.kimchongmu.api.trip.ROLE_ORGANIZER
import dev.kimchongmu.api.trip.TripRepository
import dev.kimchongmu.api.user.UserRepository
import org.junit.jupiter.api.Test
import org.springframework.boot.builder.SpringApplicationBuilder
import org.springframework.boot.web.context.WebServerApplicationContext
import org.testcontainers.containers.PostgreSQLContainer
import org.testcontainers.junit.jupiter.Container
import org.testcontainers.junit.jupiter.Testcontainers
import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.time.Duration
import java.util.UUID
import java.util.concurrent.TimeUnit
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/**
 * 열린 SSE 연결이 서버 종료(배포)를 붙잡지 않는지, 진짜 서버(Tomcat)를 띄웠다 꺼서 확인한다.
 * 고치기 전에는 graceful shutdown이 SSE 요청이 끝나기를 30초 기다린 뒤에야 종료됐다.
 * 테스트가 직접 끄는 서버라서 @SpringBootTest 대신 SpringApplicationBuilder로 띄운다.
 */
@Testcontainers
class TripEventsShutdownTest {
    companion object {
        @Container
        @JvmStatic
        val postgres = PostgreSQLContainer("postgres:16-alpine")
    }

    @Test
    fun `열린 SSE 연결이 있어도 서버는 바로 종료되고, 연결은 끝난다`() {
        val context = SpringApplicationBuilder(KimchongmuApiApplication::class.java).run(
            "--server.port=0",
            "--spring.datasource.url=${postgres.jdbcUrl}",
            "--spring.datasource.username=${postgres.username}",
            "--spring.datasource.password=${postgres.password}",
        )
        val port = (context as WebServerApplicationContext).webServer.port
        val users = context.getBean(UserRepository::class.java)
        val trips = context.getBean(TripRepository::class.java)
        val hub = context.getBean(TripSseHub::class.java)

        val user = users.upsertByKakaoId("k-${UUID.randomUUID()}", "총무", null)
        val tripId = trips.insert("홍콩", null, null, null, "KRW", "SHUT01", user.id)
        trips.addMember(tripId, user.id, ROLE_ORGANIZER)

        val request = HttpRequest.newBuilder(URI("http://localhost:$port/api/trips/$tripId/events"))
            .header("Cookie", "$SESSION_COOKIE=${context.getBean(SessionTokens::class.java).issue(user.id)}")
            .header("Accept", "text/event-stream")
            .build()
        val response = HttpClient.newHttpClient().sendAsync(request, HttpResponse.BodyHandlers.ofLines())
            .get(5, TimeUnit.SECONDS)
        assertEquals(200, response.statusCode())
        val body = response.body().iterator()
        assertTrue(body.next().startsWith("retry:"), "연결되자마자 첫 메시지가 온다")
        assertEquals(1, hub.subscriberCount(tripId))

        val started = System.nanoTime()
        context.close()
        val took = Duration.ofNanos(System.nanoTime() - started)

        assertTrue(took < Duration.ofSeconds(10), "종료가 ${took.toMillis()}ms 걸렸다 (SSE 연결이 graceful shutdown을 붙잡음)")
        // 서버가 연결을 닫았으므로 남은 줄을 다 읽으면 스트림이 끝난다 (브라우저는 여기서 다시 연결한다)
        while (body.hasNext()) body.next()
    }
}
