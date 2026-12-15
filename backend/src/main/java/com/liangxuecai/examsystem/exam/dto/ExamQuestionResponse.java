package com.liangxuecai.examsystem.exam.dto;

import java.math.BigDecimal;
import java.util.List;

import com.liangxuecai.examsystem.question.QuestionType;

public record ExamQuestionResponse(
        Long id,
        Long sourceQuestionId,
        QuestionType type,
        String stem,
        String explanation,
        BigDecimal score,
        int order,
        List<ExamQuestionOptionResponse> options) {
}
