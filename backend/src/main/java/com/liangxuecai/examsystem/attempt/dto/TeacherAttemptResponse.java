package com.liangxuecai.examsystem.attempt.dto;

import java.math.BigDecimal;
import java.time.Instant;

import com.liangxuecai.examsystem.attempt.AttemptStatus;
import com.liangxuecai.examsystem.attempt.SubmitReason;

public record TeacherAttemptResponse(
        Long attemptId,
        Long studentId,
        String username,
        String displayName,
        AttemptStatus status,
        Instant startedAt,
        Instant deadlineAt,
        Instant submittedAt,
        SubmitReason submitReason,
        BigDecimal score,
        BigDecimal maxScore) {
}
