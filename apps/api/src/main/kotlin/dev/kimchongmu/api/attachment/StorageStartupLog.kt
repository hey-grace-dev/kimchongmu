package dev.kimchongmu.api.attachment

import org.slf4j.LoggerFactory
import org.springframework.boot.context.event.ApplicationReadyEvent
import org.springframework.context.event.EventListener
import org.springframework.stereotype.Component

/** 서버가 켜질 때 파일을 어디에 저장하는지 로그에 남긴다 (R2 설정이 실제로 먹었는지 배포 로그로 확인하려고) */
@Component
class StorageStartupLog(private val storage: FileStorage) {
    @EventListener(ApplicationReadyEvent::class)
    fun report() {
        val where = if (storage is R2FileStorage) "Cloudflare R2" else "DB (R2_ENDPOINT가 비어 있음)"
        LoggerFactory.getLogger(javaClass).info("파일 저장소: {}", where)
    }
}
