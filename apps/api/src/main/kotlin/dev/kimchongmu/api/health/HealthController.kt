package dev.kimchongmu.api.health

import org.springframework.beans.factory.annotation.Value
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController

data class HealthResponse(val status: String, val version: String)

/** 프론트에서 서버 연결 여부를 확인하는 가벼운 엔드포인트. 운영 지표는 /actuator/health를 쓴다. */
@RestController
@RequestMapping("/api/health")
class HealthController(
    @Value("\${app.version}") private val version: String,
) {
    @GetMapping
    fun health() = HealthResponse(status = "ok", version = version)
}
