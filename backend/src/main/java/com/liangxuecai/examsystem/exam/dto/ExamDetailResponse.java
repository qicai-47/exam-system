package com.liangxuecai.examsystem.exam.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

import com.liangxuecai.examsystem.exam.ExamPhase;
import com.liangxuecai.examsystem.exam.ExamStatus;

public record ExamDetailResponse(
        Long id,
        String title,
        String description,
        int durationMinutes,
        Instant startAt,
        Instant endAt,
        BigDecimal passScore,
        ExamStatus status,
        ExamPhase phase,
        Instant publishedAt,
        int questionCount,
        BigDecimal totalScore,
        List<ExamQuestionResponse> questions,
        Instant createdAt,
        Instant updatedAt) {
}
