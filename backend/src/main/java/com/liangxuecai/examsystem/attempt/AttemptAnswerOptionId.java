package com.liangxuecai.examsystem.attempt;

import java.io.Serializable;
import java.util.Objects;

public class AttemptAnswerOptionId implements Serializable {

    private Long attemptId;
    private Long examQuestionId;
    private Long optionId;

    public AttemptAnswerOptionId() {
    }

    public AttemptAnswerOptionId(Long attemptId, Long examQuestionId, Long optionId) {
        this.attemptId = attemptId;
        this.examQuestionId = examQuestionId;
        this.optionId = optionId;
    }

    public Long getAttemptId() {
        return attemptId;
    }

    public Long getExamQuestionId() {
        return examQuestionId;
    }

    public Long getOptionId() {
        return optionId;
    }

    @Override
    public boolean equals(Object other) {
        if (this == other) {
            return true;
        }
        if (!(other instanceof AttemptAnswerOptionId that)) {
            return false;
        }
        return Objects.equals(attemptId, that.attemptId)
                && Objects.equals(examQuestionId, that.examQuestionId)
                && Objects.equals(optionId, that.optionId);
    }

    @Override
    public int hashCode() {
        return Objects.hash(attemptId, examQuestionId, optionId);
    }
}
