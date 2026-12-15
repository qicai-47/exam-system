package com.liangxuecai.examsystem.attempt.dto;

import java.math.BigDecimal;
import java.time.Instant;

import com.liangxuecai.examsystem.attempt.AttemptStatus;
import com.liangxuecai.examsystem.attempt.SubmitReason;

public record SubmitAttemptResponse(
        Long attemptId,
        AttemptStatus status,
        BigDecimal score,
        BigDecimal maxScore,
        Instant submittedAt,
        SubmitReason submitReason) {
}
