package dev.kimchongmu.api.attachment

import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Component

/**
 * 파일 내용을 저장하는 곳. 서비스는 이 인터페이스만 쓴다.
 * - 지금: [DbFileStorage] — PostgreSQL(BYTEA)에 저장. 새 계정·키 없이 바로 쓸 수 있다.
 * - 나중에(파일이 많아지면): S3·R2 구현을 만들어 갈아 끼우면 된다. 서비스·컨트롤러·테이블(attachments)은 그대로.
 */
interface FileStorage {
    fun put(key: String, content: ByteArray)
    fun get(key: String): ByteArray?
    fun delete(key: String)
}

@Component
class DbFileStorage(private val jdbc: JdbcTemplate) : FileStorage {
    override fun put(key: String, content: ByteArray) {
        jdbc.update("INSERT INTO stored_files (file_key, content, size_bytes) VALUES (?, ?, ?)", key, content, content.size)
    }

    override fun get(key: String): ByteArray? =
        jdbc.query("SELECT content FROM stored_files WHERE file_key = ?", { rs, _ -> rs.getBytes("content") }, key)
            .firstOrNull()

    override fun delete(key: String) {
        jdbc.update("DELETE FROM stored_files WHERE file_key = ?", key)
    }
}
