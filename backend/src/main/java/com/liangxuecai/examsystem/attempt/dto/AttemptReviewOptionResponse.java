package com.liangxuecai.examsystem.attempt.dto;

public record AttemptReviewOptionResponse(
        Long id,
        String optionKey,
        String content,
        boolean isCorrect,
        int order) {
}
