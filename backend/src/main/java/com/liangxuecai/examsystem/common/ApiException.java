package com.liangxuecai.examsystem.common;

import java.util.List;
import java.util.Objects;

import org.springframework.http.HttpStatus;

/**
 * An expected, client-visible failure with a stable machine-readable code.
 * Optional field errors let service-layer validation use the same ProblemDetail shape
 * as bean validation on request DTOs.
 */
public class ApiException extends RuntimeException {

    private final HttpStatus status;
    private final String code;
    private final List<FieldViolation> fieldErrors;

    public ApiException(HttpStatus status, String code, String message) {
        this(status, code, message, List.of());
    }

    public ApiException(HttpStatus status, String code, String message, List<FieldViolation> fieldErrors) {
        super(message);
        this.status = Objects.requireNonNull(status, "status");
        this.code = Objects.requireNonNull(code, "code");
        this.fieldErrors = fieldErrors == null ? List.of() : List.copyOf(fieldErrors);
    }

    public HttpStatus getStatus() {
        return status;
    }

    public String getCode() {
        return code;
    }

    public List<FieldViolation> getFieldErrors() {
        return fieldErrors;
    }
}
