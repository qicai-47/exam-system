package com.liangxuecai.examsystem.question.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record QuestionOptionRequest(
        @NotBlank(message = "选项内容不能为空")
        @Size(max = 1000, message = "选项内容不能超过 1000 个字符")
        String content,

        @NotNull(message = "请指定选项是否正确")
        Boolean isCorrect) {
}
