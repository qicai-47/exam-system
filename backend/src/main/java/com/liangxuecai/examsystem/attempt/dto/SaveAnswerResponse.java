package com.liangxuecai.examsystem.attempt.dto;

import java.time.Instant;
import java.util.List;

public record SaveAnswerResponse(
        Long examQuestionId,
        List<Long> selectedOptionIds,
        Instant savedAt,
        Instant serverTime) {
}
