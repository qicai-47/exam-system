package com.liangxuecai.examsystem.attempt.dto;

import java.math.BigDecimal;
import java.time.Instant;

import com.liangxuecai.examsystem.attempt.AttemptStatus;
import com.liangxuecai.examsystem.attempt.SubmitReason;

public record StudentAttemptSummary(
        Long id,
        AttemptStatus status,
        Instant deadlineAt,
        Instant submittedAt,
        BigDecimal score,
        BigDecimal maxScore,
        SubmitReason submitReason) {
}
