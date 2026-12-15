package com.liangxuecai.examsystem.question.dto;

public record QuestionOptionResponse(
        Long id,
        String optionKey,
        String content,
        boolean isCorrect,
        int order) {
}
