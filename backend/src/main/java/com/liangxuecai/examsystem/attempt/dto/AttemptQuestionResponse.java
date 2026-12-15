package com.liangxuecai.examsystem.attempt.dto;

import java.math.BigDecimal;
import java.util.List;

import com.liangxuecai.examsystem.question.QuestionType;

public record AttemptQuestionResponse(
        Long examQuestionId,
        int order,
        QuestionType type,
        String stem,
        BigDecimal score,
        List<AttemptQuestionOptionResponse> options) {
}
