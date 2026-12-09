package dev.kimchongmu.api.user

import org.junit.jupiter.api.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

/** 송금 링크는 토스·카카오페이 주소만, 흔한 입력 실수는 고쳐서 받는다 */
class PaymentLinksTest {
    @Test
    fun `토스와 카카오페이 링크는 https로 맞춰 받는다`() {
        assertEquals("https://toss.me/minji", PaymentLinks.normalize("toss.me/minji"))
        assertEquals("https://toss.me/minji", PaymentLinks.normalize("https://toss.me/minji/"))
        assertEquals("https://qr.kakaopay.com/Ej8abc123", PaymentLinks.normalize("https://qr.kakaopay.com/Ej8abc123"))
    }

    @Test
    fun `다른 사이트·http·아이디 없는 주소·속이는 주소는 거절한다`() {
        assertNull(PaymentLinks.normalize("https://evil.example/toss.me"))
        assertNull(PaymentLinks.normalize("http://toss.me/minji"))
        assertNull(PaymentLinks.normalize("https://toss.me/"))
        assertNull(PaymentLinks.normalize("https://toss.me.evil.example/minji"))
        assertNull(PaymentLinks.normalize("https://user@toss.me/minji"))
        assertNull(PaymentLinks.normalize("javascript:alert(1)"))
        assertNull(PaymentLinks.normalize("toss.me/min ji"))
    }
}
