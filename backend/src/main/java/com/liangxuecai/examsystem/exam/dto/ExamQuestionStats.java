package com.liangxuecai.examsystem.exam.dto;

import java.math.BigDecimal;

public record ExamQuestionStats(Long examId, Long questionCount, BigDecimal totalScore) {
}
