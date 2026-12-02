package dev.kimchongmu.api.push

import nl.martijndwars.webpush.Notification
import nl.martijndwars.webpush.PushService
import org.bouncycastle.jce.provider.BouncyCastleProvider
import org.junit.jupiter.api.Test
import java.math.BigInteger
import java.security.KeyPairGenerator
import java.security.Security
import java.security.interfaces.ECPrivateKey
import java.security.interfaces.ECPublicKey
import java.security.spec.ECGenParameterSpec
import java.util.Base64
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/**
 * 진짜 라이브러리로 알림 요청을 "만들기만" 해 본다 (보내지는 않는다).
 * scripts/vapid-keys.mjs가 만드는 키 형식(공개키 65바이트, 비밀키 32바이트 base64url)을
 * 라이브러리가 그대로 받아 서명·암호화할 수 있는지 확인한다.
 */
class WebPushSenderTest {
    private val b64 = Base64.getUrlEncoder().withoutPadding()

    private fun p256() = KeyPairGenerator.getInstance("EC").apply { initialize(ECGenParameterSpec("secp256r1")) }.generateKeyPair()

    /** 공개키 → 0x04 + x(32) + y(32) */
    private fun raw(pub: ECPublicKey): ByteArray {
        fun fixed(n: BigInteger) = n.toByteArray().let { if (it.size > 32) it.takeLast(32).toByteArray() else ByteArray(32 - it.size) + it }
        return byteArrayOf(4) + fixed(pub.w.affineX) + fixed(pub.w.affineY)
    }

    private fun rawPrivate(priv: ECPrivateKey): ByteArray =
        priv.s.toByteArray().let { if (it.size > 32) it.takeLast(32).toByteArray() else ByteArray(32 - it.size) + it }

    @Test
    fun `VAPID 키 형식으로 알림 요청을 만들 수 있다`() {
        if (Security.getProvider(BouncyCastleProvider.PROVIDER_NAME) == null) Security.addProvider(BouncyCastleProvider())
        val server = p256()
        val device = p256() // 브라우저가 만드는 기기 키 흉내
        val service = PushService(
            b64.encodeToString(raw(server.public as ECPublicKey)),
            b64.encodeToString(rawPrivate(server.private as ECPrivateKey)),
            "mailto:test@example.com",
        )
        val notification = Notification(
            "https://fcm.googleapis.com/fcm/send/abc",
            b64.encodeToString(raw(device.public as ECPublicKey)),
            b64.encodeToString(ByteArray(16) { 7 }),
            """{"title":"홍콩","body":"알림","url":"/"}""",
        )
        val post = service.preparePost(notification, nl.martijndwars.webpush.Encoding.AES128GCM)
        assertEquals("aes128gcm", post.getFirstHeader("Content-Encoding").value)
        assertTrue(post.getFirstHeader("Authorization").value.startsWith("vapid t="), "VAPID 서명 헤더")
        assertTrue(post.entity.contentLength > 0, "암호화된 내용")
    }
}
