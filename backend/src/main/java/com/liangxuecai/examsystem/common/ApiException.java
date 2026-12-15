package com.liangxuecai.examsystem.common;

import java.util.Objects;

import org.springframework.http.HttpStatus;

/**
 * An expected, client-visible failure with a stable machine-readable code.
 */
public class ApiException extends RuntimeException {

    private final HttpStatus status;
    private final String code;

    public ApiException(HttpStatus status, String code, String message) {
        super(message);
        this.status = Objects.requireNonNull(status, "status");
        this.code = Objects.requireNonNull(code, "code");
    }

    public HttpStatus getStatus() {
        return status;
    }

    public String getCode() {
        return code;
    }
}
