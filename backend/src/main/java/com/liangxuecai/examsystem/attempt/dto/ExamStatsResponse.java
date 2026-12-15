package com.liangxuecai.examsystem.attempt.dto;

import java.math.BigDecimal;
import java.util.List;

public record ExamStatsResponse(
        Long examId,
        BigDecimal passScore,
        int attemptCount,
        int submittedCount,
        int inProgressCount,
        BigDecimal averageScore,
        BigDecimal highestScore,
        BigDecimal lowestScore,
        BigDecimal passRate,
        List<ScoreDistributionResponse> distribution,
        List<QuestionStatsResponse> questions) {
}
