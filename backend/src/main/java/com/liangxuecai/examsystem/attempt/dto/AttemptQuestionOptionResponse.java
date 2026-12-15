package com.liangxuecai.examsystem.attempt.dto;

public record AttemptQuestionOptionResponse(
        Long id,
        String optionKey,
        String content,
        int order) {
}
