package com.liangxuecai.examsystem.exam.dto;

import java.util.List;

import jakarta.validation.constraints.NotNull;

public record ReorderExamQuestionsRequest(
        @NotNull(message = "题目顺序不能为空")
        List<Long> examQuestionIds) {
}
