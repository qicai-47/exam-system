package com.liangxuecai.examsystem.attempt;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;

@Entity
@Table(name = "attempt_answer_option")
@IdClass(AttemptAnswerOptionId.class)
public class AttemptAnswerOption {

    @Id
    @Column(name = "attempt_id", nullable = false)
    private Long attemptId;

    @Id
    @Column(name = "exam_question_id", nullable = false)
    private Long examQuestionId;

    @Id
    @Column(name = "option_id", nullable = false)
    private Long optionId;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected AttemptAnswerOption() {
    }

    public AttemptAnswerOption(Long attemptId, Long examQuestionId, Long optionId, Instant updatedAt) {
        this.attemptId = attemptId;
        this.examQuestionId = examQuestionId;
        this.optionId = optionId;
        this.updatedAt = updatedAt;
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

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
