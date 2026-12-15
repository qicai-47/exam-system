package com.liangxuecai.examsystem.attempt.dto;

import java.time.Instant;

import com.liangxuecai.examsystem.attempt.AttemptStatus;

public record AttemptStartResponse(
        Long attemptId,
        Long examId,
        String examTitle,
        AttemptStatus status,
        Instant startedAt,
        Instant deadlineAt,
        Instant serverTime) {
}
