package com.liangxuecai.examsystem.attempt;

import com.liangxuecai.examsystem.attempt.dto.AttemptStartResponse;

public record AttemptStartResult(AttemptStartResponse response, boolean created) {
}
