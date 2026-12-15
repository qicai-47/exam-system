package com.liangxuecai.examsystem.attempt.dto;

import java.util.List;

public record AttemptAnswerResponse(
        Long examQuestionId,
        List<Long> selectedOptionIds) {
}
