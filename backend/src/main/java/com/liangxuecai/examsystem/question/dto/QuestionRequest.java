package com.liangxuecai.examsystem.question.dto;

import java.util.List;

import com.liangxuecai.examsystem.question.QuestionType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record QuestionRequest(
        @NotNull(message = "题型不能为空")
        QuestionType type,

        @NotBlank(message = "题干不能为空")
        @Size(max = 2000, message = "题干不能超过 2000 个字符")
        String stem,

        @Size(max = 2000, message = "解析不能超过 2000 个字符")
        String explanation,

        @NotNull(message = "选项不能为空")
        @Size(min = 2, max = 8, message = "选项数量必须在 2 到 8 个之间")
        @Valid
        List<QuestionOptionRequest> options) {
}
