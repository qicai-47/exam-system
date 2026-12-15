package com.liangxuecai.examsystem.attempt.dto;

import java.math.BigDecimal;
import java.time.Instant;

import com.liangxuecai.examsystem.exam.ExamPhase;

public record StudentExamResponse(
        Long id,
        String title,
        String description,
        int durationMinutes,
        Instant startAt,
        Instant endAt,
        BigDecimal passScore,
        ExamPhase phase,
        int questionCount,
        BigDecimal totalScore,
        StudentAttemptSummary myAttempt) {
}
