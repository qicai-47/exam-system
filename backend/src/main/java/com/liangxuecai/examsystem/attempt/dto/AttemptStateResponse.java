package com.liangxuecai.examsystem.attempt.dto;

import java.time.Instant;
import java.util.List;

import com.liangxuecai.examsystem.attempt.AttemptStatus;

public record AttemptStateResponse(
        Long attemptId,
        Long examId,
        String examTitle,
        AttemptStatus status,
        Instant startedAt,
        Instant deadlineAt,
        Instant serverTime,
        List<AttemptQuestionResponse> questions,
        List<AttemptAnswerResponse> answers) {
}
