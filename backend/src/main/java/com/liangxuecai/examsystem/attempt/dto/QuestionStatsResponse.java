package com.liangxuecai.examsystem.attempt.dto;

import java.math.BigDecimal;

public record QuestionStatsResponse(
        Long examQuestionId,
        int order,
        String stem,
        BigDecimal score,
        int answeredCount,
        int correctCount,
        BigDecimal accuracy) {
}
