plugins {
    id("org.springframework.boot") version "3.5.16"
    id("io.spring.dependency-management") version "1.1.7"
    kotlin("jvm") version "2.1.21"
    kotlin("plugin.spring") version "2.1.21"
}

group = "dev.kimchongmu"
version = "0.1.0"

java {
    toolchain {
        languageVersion = JavaLanguageVersion.of(21)
    }
}

repositories {
    mavenCentral()
}

// Docker 29는 API 1.44 미만 클라이언트를 거부한다. Spring Boot 3.5.6이 관리하는
// Testcontainers 1.21.3은 1.32로 접속해 CI에서 실패하므로 1.21.4로 올린다.
extra["testcontainers.version"] = "1.21.4"

dependencies {
    implementation("org.springframework.boot:spring-boot-starter-web")
    implementation("org.springframework.boot:spring-boot-starter-validation")
    implementation("org.springframework.boot:spring-boot-starter-jdbc")
    implementation("org.springframework.boot:spring-boot-starter-actuator")
    implementation("com.fasterxml.jackson.module:jackson-module-kotlin")
    implementation("org.jetbrains.kotlin:kotlin-reflect")
    implementation("org.flywaydb:flyway-core")
    implementation("org.flywaydb:flyway-database-postgresql")
    runtimeOnly("org.postgresql:postgresql")

    // 로그인 쿠키에 담을 JWT(서명된 토큰) 생성·검증
    implementation("io.jsonwebtoken:jjwt-api:0.12.6")
    runtimeOnly("io.jsonwebtoken:jjwt-impl:0.12.6")
    runtimeOnly("io.jsonwebtoken:jjwt-jackson:0.12.6")

    // 웹 푸시 알림: 브라우저가 요구하는 암호화(RFC 8291)와 서버 서명(VAPID)을 처리한다
    implementation("nl.martijndwars:web-push:5.1.2")
    implementation("org.bouncycastle:bcprov-jdk18on:1.87")
    // web-push가 끌어오는 jose4j 0.7.9에는 알려진 취약점(CVE-2023-51775)이 있어 고친 버전으로 올린다
    implementation("org.bitbucket.b_c:jose4j:0.9.6")
    // 전송 결과(HTTP 상태 코드)를 읽으려고 web-push가 쓰는 HTTP 라이브러리를 코드에서도 쓴다
    implementation("org.apache.httpcomponents:httpcore:4.4.16")

    // 파일 저장소(Cloudflare R2, S3와 같은 방식). 설정이 없으면 쓰지 않고 DB에 저장한다 (attachment/R2FileStorage)
    // HTTP는 가벼운 JDK 내장 클라이언트(url-connection)만 쓴다: 무료 서버 메모리(512MB)를 아끼려고 netty·apache 구현은 뺀다
    implementation(platform("software.amazon.awssdk:bom:2.60.2"))
    implementation("software.amazon.awssdk:s3") {
        exclude(group = "software.amazon.awssdk", module = "netty-nio-client")
        exclude(group = "software.amazon.awssdk", module = "apache-client")
    }
    implementation("software.amazon.awssdk:url-connection-client")

    // 오류 알림(Sentry). SENTRY_DSN이 비어 있으면 아무것도 보내지 않는다
    implementation("io.sentry:sentry-spring-boot-starter-jakarta:8.67.0")

    // 알림 요청이 제대로 만들어지는지(헤더·암호화) 테스트에서 들여다볼 때
    testImplementation("org.apache.httpcomponents:httpclient:4.5.13")
    testImplementation("org.springframework.boot:spring-boot-starter-test")
    testImplementation("org.springframework.boot:spring-boot-testcontainers")
    testImplementation("org.testcontainers:junit-jupiter")
    testImplementation("org.testcontainers:postgresql")
    testImplementation("org.jetbrains.kotlin:kotlin-test-junit5")
    testRuntimeOnly("org.junit.platform:junit-platform-launcher")
}

kotlin {
    compilerOptions {
        freeCompilerArgs.addAll("-Xjsr305=strict")
    }
}

// 실행용 jar(bootJar) 하나만 만든다. 기본으로 같이 생기는 "-plain.jar"는 Docker 이미지에 필요 없다
tasks.named<Jar>("jar") {
    enabled = false
}

tasks.withType<Test> {
    useJUnitPlatform()
}
