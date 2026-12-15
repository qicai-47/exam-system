package com.liangxuecai.examsystem.config;

import java.nio.file.Path;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Configuration for the embedded PostgreSQL used by the local and test profiles.
 * Paths are resolved against the process working directory.
 */
@ConfigurationProperties(prefix = "app.embedded-postgres")
public record EmbeddedPostgresProperties(Path dataDir, Path workingDir, boolean cleanDataDirectory, String locale) {
}
