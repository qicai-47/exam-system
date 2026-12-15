package com.liangxuecai.examsystem.common;

import java.util.List;

import org.springframework.http.HttpStatus;

public final class Paging {

    public static final int DEFAULT_SIZE = 20;
    public static final int MAX_SIZE = 100;

    private Paging() {
    }

    public static void validate(int page, int size) {
        if (page < 0) {
            throw validation("page", "page 不能小于 0");
        }
        if (size < 1 || size > MAX_SIZE) {
            throw validation("size", "size 必须在 1 到 " + MAX_SIZE + " 之间");
        }
    }

    private static ApiException validation(String field, String message) {
        return new ApiException(
                HttpStatus.BAD_REQUEST,
                "VALIDATION_FAILED",
                "请求参数校验失败",
                List.of(new FieldViolation(field, message)));
    }
}
