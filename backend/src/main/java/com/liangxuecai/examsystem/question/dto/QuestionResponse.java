package com.liangxuecai.examsystem.question.dto;

import java.time.Instant;
import java.util.List;

import com.liangxuecai.examsystem.question.QuestionType;

public record QuestionResponse(
        Long id,
        QuestionType type,
        String stem,
        String explanation,
        List<QuestionOptionResponse> options,
        Instant createdAt,
        Instant updatedAt) {
}
