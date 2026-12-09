package dev.kimchongmu.api.attachment

import org.junit.jupiter.api.Test
import kotlin.test.assertEquals

/** Cloudflare 화면에서 복사한 R2 주소를 그대로 넣어도 맞게 쓰는지 */
class R2EndpointTest {
    private val expected = "https://abc123.r2.cloudflarestorage.com"

    @Test
    fun `주소 끝의 버킷 이름·빗금·공백은 떼어 낸다`() {
        assertEquals(expected, R2Endpoint.normalize(expected, "kimchongmu-files").toString())
        assertEquals(expected, R2Endpoint.normalize("$expected/", "kimchongmu-files").toString())
        assertEquals(expected, R2Endpoint.normalize("$expected/kimchongmu-files", "kimchongmu-files").toString())
        assertEquals(expected, R2Endpoint.normalize("  $expected/kimchongmu-files/ ", "kimchongmu-files").toString())
    }

    @Test
    fun `https를 빼먹어도 붙인다`() {
        assertEquals(expected, R2Endpoint.normalize("abc123.r2.cloudflarestorage.com", "kimchongmu-files").toString())
    }
}
