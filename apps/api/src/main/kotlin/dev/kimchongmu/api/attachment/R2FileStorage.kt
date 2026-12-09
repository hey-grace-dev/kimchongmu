package dev.kimchongmu.api.attachment

import org.slf4j.LoggerFactory
import org.springframework.beans.factory.annotation.Value
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.context.annotation.Primary
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider
import software.amazon.awssdk.core.sync.RequestBody
import software.amazon.awssdk.http.urlconnection.UrlConnectionHttpClient
import software.amazon.awssdk.regions.Region
import software.amazon.awssdk.services.s3.S3Client
import software.amazon.awssdk.services.s3.S3Configuration
import software.amazon.awssdk.services.s3.model.NoSuchKeyException
import java.net.URI

/**
 * 파일을 Cloudflare R2(S3와 같은 방식의 저장소)에 둔다.
 * app.storage.r2.endpoint가 설정됐을 때만 켜지고, 아니면 예전처럼 DB에 저장한다(DbFileStorage).
 *
 * 옮겨 가는 동안 예전 파일도 그대로 열리게:
 * - 새 파일은 R2에 저장
 * - 읽을 때는 R2에서 먼저 찾고, 없으면 DB(예전 파일)에서 찾는다
 * - 지울 때는 양쪽에서 지운다
 * 그래서 따로 옮기는 작업 없이 설정만 넣으면 된다.
 */
class R2FileStorage(
    private val s3: S3Client,
    private val bucket: String,
    private val legacy: FileStorage,
) : FileStorage {
    override fun put(key: String, content: ByteArray) {
        s3.putObject({ it.bucket(bucket).key(key).contentLength(content.size.toLong()) }, RequestBody.fromBytes(content))
    }

    override fun get(key: String): ByteArray? =
        try {
            s3.getObjectAsBytes { it.bucket(bucket).key(key) }.asByteArray()
        } catch (_: NoSuchKeyException) {
            legacy.get(key)
        }

    override fun delete(key: String) {
        s3.deleteObject { it.bucket(bucket).key(key) }
        legacy.delete(key)
    }
}

@Configuration
// 값이 비어 있으면(기본) 켜지지 않는다. (@ConditionalOnProperty는 빈 문자열도 "있음"으로 봐서 식으로 확인한다)
@ConditionalOnExpression("!'\${app.storage.r2.endpoint:}'.isEmpty()")
class R2StorageConfig {
    @Bean
    @Primary
    fun r2FileStorage(
        @Value("\${app.storage.r2.endpoint}") endpoint: String,
        @Value("\${app.storage.r2.bucket}") bucket: String,
        @Value("\${app.storage.r2.access-key}") accessKey: String,
        @Value("\${app.storage.r2.secret-key}") secretKey: String,
        db: DbFileStorage,
    ): FileStorage {
        val s3 = S3Client.builder()
            .endpointOverride(R2Endpoint.normalize(endpoint, bucket))
            .region(Region.of("auto")) // R2는 지역 대신 auto
            .credentialsProvider(StaticCredentialsProvider.create(AwsBasicCredentials.create(accessKey, secretKey)))
            .serviceConfiguration(S3Configuration.builder().pathStyleAccessEnabled(true).build())
            .httpClient(UrlConnectionHttpClient.create())
            .build()
        LoggerFactory.getLogger(R2StorageConfig::class.java)
            .info("파일 저장소: Cloudflare R2 (버킷 {}, 주소 {})", bucket, R2Endpoint.normalize(endpoint, bucket).host)
        return R2FileStorage(s3, bucket, db)
    }
}

object R2Endpoint {
    /**
     * R2 주소는 "https://<계정 ID>.r2.cloudflarestorage.com" 이어야 한다.
     * Cloudflare 화면에서 복사하면 끝에 "/버킷이름"이 붙어 있는 경우가 많아, 그대로 쓰면 파일이
     * 버킷 안의 "버킷이름/" 폴더로 들어가거나 엉뚱한 버킷을 찾는다. 그래서 주소 뒤의 경로·공백은 떼어 낸다.
     */
    fun normalize(raw: String, bucket: String): URI {
        val uri = URI.create(raw.trim().let { if ("://" in it) it else "https://$it" })
        if (!uri.path.isNullOrEmpty() && uri.path != "/") {
            LoggerFactory.getLogger(R2Endpoint::class.java)
                .warn("R2_ENDPOINT 끝의 경로({})는 무시해요. 버킷은 R2_BUCKET({})으로 정해요", uri.path, bucket)
        }
        return URI.create("${uri.scheme}://${uri.authority}")
    }
}
