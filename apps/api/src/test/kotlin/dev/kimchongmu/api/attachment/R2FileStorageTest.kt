package dev.kimchongmu.api.attachment

import org.junit.jupiter.api.Test
import org.testcontainers.containers.GenericContainer
import org.testcontainers.containers.wait.strategy.Wait
import org.testcontainers.junit.jupiter.Container
import org.testcontainers.junit.jupiter.Testcontainers
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider
import software.amazon.awssdk.http.urlconnection.UrlConnectionHttpClient
import software.amazon.awssdk.regions.Region
import software.amazon.awssdk.services.s3.S3Client
import software.amazon.awssdk.services.s3.S3Configuration
import java.net.URI
import kotlin.test.assertContentEquals
import kotlin.test.assertNull

/**
 * R2 저장소를 S3와 같은 방식으로 동작하는 가짜 서버(adobe/s3mock)로 확인한다.
 * 예전(DB) 파일은 R2에 없으면 DB에서 읽고, 지우면 양쪽에서 지워지는지.
 */
@Testcontainers
class R2FileStorageTest {
    companion object {
        @Container
        @JvmStatic
        val s3mock: GenericContainer<*> = GenericContainer("adobe/s3mock:5.2.3")
            .withExposedPorts(9090)
            .withEnv("COM_ADOBE_TESTING_S3MOCK_STORE_INITIAL_BUCKETS", "test")
            .waitingFor(Wait.forHttp("/").forPort(9090))
    }

    /** DB 저장소 대신 쓰는 메모리 저장소 (예전 파일 역할) */
    private class MemoryStorage : FileStorage {
        val files = mutableMapOf<String, ByteArray>()
        override fun put(key: String, content: ByteArray) { files[key] = content }
        override fun get(key: String) = files[key]
        override fun delete(key: String) { files.remove(key) }
    }

    private fun storage(legacy: FileStorage): R2FileStorage {
        val s3 = S3Client.builder()
            .endpointOverride(URI.create("http://${s3mock.host}:${s3mock.getMappedPort(9090)}"))
            .region(Region.of("auto"))
            .credentialsProvider(StaticCredentialsProvider.create(AwsBasicCredentials.create("test", "test")))
            .serviceConfiguration(S3Configuration.builder().pathStyleAccessEnabled(true).build())
            .httpClient(UrlConnectionHttpClient.create())
            .build()
        return R2FileStorage(s3, "test", legacy)
    }

    @Test
    fun `새 파일은 R2에, 예전 파일은 DB에서 읽고, 지우면 둘 다 지운다`() {
        val legacy = MemoryStorage().apply { put("old", byteArrayOf(1, 2, 3)) }
        val r2 = storage(legacy)

        r2.put("new", byteArrayOf(9, 8, 7))
        assertContentEquals(byteArrayOf(9, 8, 7), r2.get("new"))
        assertNull(legacy.get("new")) // DB에는 저장하지 않는다

        assertContentEquals(byteArrayOf(1, 2, 3), r2.get("old")) // R2에 없으면 예전 저장소에서
        r2.delete("old")
        assertNull(r2.get("old"))
        assertNull(r2.get("없는 파일"))
    }
}
