package com.liangxuecai.examsystem.attempt.dto;

import java.util.List;

import jakarta.validation.constraints.NotNull;

public record SaveAnswerRequest(
        @NotNull(message = "选项列表不能为空")
        List<Long> selectedOptionIds) {
}
