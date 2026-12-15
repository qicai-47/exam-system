package com.liangxuecai.examsystem.exam.dto;

import java.math.BigDecimal;
import java.time.Instant;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record ExamRequest(
        @NotBlank(message = "考试标题不能为空")
        @Size(max = 200, message = "考试标题不能超过 200 个字符")
        String title,

        @Size(max = 2000, message = "考试说明不能超过 2000 个字符")
        String description,

        @NotNull(message = "考试时长不能为空")
        @Min(value = 1, message = "考试时长必须在 1 到 600 分钟之间")
        @Max(value = 600, message = "考试时长必须在 1 到 600 分钟之间")
        Integer durationMinutes,

        @NotNull(message = "开始时间不能为空")
        Instant startAt,

        @NotNull(message = "结束时间不能为空")
        Instant endAt,

        @DecimalMin(value = "0.00", message = "及格分不能小于 0")
        @Digits(integer = 8, fraction = 2, message = "及格分最多 8 位整数和 2 位小数")
        BigDecimal passScore) {
}
