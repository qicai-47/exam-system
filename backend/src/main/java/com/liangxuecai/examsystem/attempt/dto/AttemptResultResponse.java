package com.liangxuecai.examsystem.attempt.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

import com.liangxuecai.examsystem.attempt.SubmitReason;

public record AttemptResultResponse(
        Long attemptId,
        Long examId,
        String examTitle,
        BigDecimal score,
        BigDecimal maxScore,
        BigDecimal passScore,
        Boolean passed,
        Instant submittedAt,
        SubmitReason submitReason,
        Instant examEndAt,
        boolean reviewAvailable,
        List<AttemptReviewResponse> review) {
}
