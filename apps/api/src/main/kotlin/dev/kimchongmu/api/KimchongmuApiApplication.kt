package dev.kimchongmu.api

import org.springframework.boot.autoconfigure.SpringBootApplication
import org.springframework.boot.context.properties.ConfigurationPropertiesScan
import org.springframework.boot.runApplication

@SpringBootApplication
@ConfigurationPropertiesScan // application.yml의 app.* 설정을 data class로 읽는다
class KimchongmuApiApplication

fun main(args: Array<String>) {
    runApplication<KimchongmuApiApplication>(*args)
}
