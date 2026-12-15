package com.liangxuecai.examsystem.config;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

import javax.sql.DataSource;

import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;

/**
 * Starts a real PostgreSQL process for local development and tests. Production
 * profiles use a normal external PostgreSQL configured through spring.datasource.*.
 */
@Configuration
@Profile({"local", "test"})
@EnableConfigurationProperties(EmbeddedPostgresProperties.class)
public class EmbeddedPostgresConfig {

    private static final Logger log = LoggerFactory.getLogger(EmbeddedPostgresConfig.class);

    @Bean(destroyMethod = "close")
    public EmbeddedPostgres embeddedPostgres(EmbeddedPostgresProperties properties) throws IOException {
        if (properties.dataDir() == null || properties.workingDir() == null) {
            throw new IllegalStateException(
                    "app.embedded-postgres.data-dir and app.embedded-postgres.working-dir are required");
        }
        Path dataDir = properties.dataDir().toAbsolutePath().normalize();
        Path workingDir = properties.workingDir().toAbsolutePath().normalize();
        Files.createDirectories(workingDir);

        // The library defaults to java.io.tmpdir; keep everything inside the project instead.
        System.setProperty("ot.epg.working-dir", workingDir.toString());
        String locale = (properties.locale() == null || properties.locale().isBlank()) ? "C" : properties.locale();

        log.info("Starting embedded PostgreSQL: dataDir={}, workingDir={}", dataDir, workingDir);
        return EmbeddedPostgres.builder()
                .setDataDirectory(dataDir)
                .setCleanDataDirectory(properties.cleanDataDirectory())
                .setOverrideWorkingDirectory(workingDir.toFile())
                .setPort(0)
                .setLocaleConfig("locale", locale)
                .setServerConfig("listen_addresses", "localhost")
                .setRegisterShutdownHook(false)
                .start();
    }

    @Bean
    public DataSource dataSource(EmbeddedPostgres embeddedPostgres) {
        HikariConfig config = new HikariConfig();
        config.setJdbcUrl("jdbc:postgresql://localhost:" + embeddedPostgres.getPort() + "/postgres");
        config.setUsername("postgres");
        config.setPassword("");
        config.setPoolName("embedded-postgres");
        return new HikariDataSource(config);
    }
}
