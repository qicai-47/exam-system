package com.liangxuecai.examsystem.attempt.dto;

import java.math.BigDecimal;
import java.util.List;

import com.liangxuecai.examsystem.question.QuestionType;

public record AttemptReviewResponse(
        Long examQuestionId,
        int order,
        QuestionType type,
        String stem,
        BigDecimal score,
        BigDecimal earnedScore,
        List<Long> selectedOptionIds,
        List<Long> correctOptionIds,
        String explanation,
        List<AttemptReviewOptionResponse> options) {
}
