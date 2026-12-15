package com.liangxuecai.examsystem.exam.dto;

import java.math.BigDecimal;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;

public record AddExamQuestionRequest(
        @NotNull(message = "题目不能为空")
        Long questionId,

        @NotNull(message = "分值不能为空")
        @DecimalMin(value = "0.01", message = "分值必须大于 0")
        @Digits(integer = 8, fraction = 2, message = "分值最多 8 位整数和 2 位小数")
        BigDecimal score) {
}
