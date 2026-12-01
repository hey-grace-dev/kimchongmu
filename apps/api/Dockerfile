# 김총무 API 이미지. Render가 이 파일로 서버를 만든다.
# 두 단계로 나눈다: ① JDK로 빌드 → ② 실행에 필요한 JRE와 jar만 남긴 작은 이미지

# ① 빌드 단계
FROM eclipse-temurin:21-jdk AS build
WORKDIR /app
# 의존성 정의를 먼저 복사해서, 코드만 바뀌었을 때는 의존성 다운로드를 다시 하지 않게(캐시) 한다
COPY gradlew settings.gradle.kts build.gradle.kts ./
COPY gradle gradle
RUN ./gradlew dependencies --no-daemon -q > /dev/null
COPY src src
# 테스트는 CI(GitHub Actions)에서 이미 돌리므로 여기서는 건너뛴다
RUN ./gradlew bootJar --no-daemon -q -x test

# ② 실행 단계
FROM eclipse-temurin:21-jre
WORKDIR /app
# root가 아닌 사용자로 실행 (컨테이너가 뚫려도 피해를 줄이기 위해)
RUN useradd --system --uid 10001 app
COPY --from=build /app/build/libs/*.jar app.jar
USER app
# Render 무료 서버는 메모리 512MB. 자바가 그 안에서 쓸 비율을 정한다.
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=70 -XX:+UseSerialGC -Xss512k"
# Render가 PORT 환경 변수를 넣어 주고, application.yml이 그 값을 쓴다 (없으면 8080)
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]
