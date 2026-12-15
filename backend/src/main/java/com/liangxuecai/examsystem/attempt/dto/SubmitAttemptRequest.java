package com.liangxuecai.examsystem.attempt.dto;

import java.util.List;

import jakarta.validation.Valid;

public record SubmitAttemptRequest(
        @Valid
        List<SubmitAnswerRequest> answers) {
}
