package com.liangxuecai.examsystem.exam.dto;

public record ExamQuestionOptionResponse(
        Long id,
        String optionKey,
        String content,
        boolean isCorrect,
        int order) {
}
