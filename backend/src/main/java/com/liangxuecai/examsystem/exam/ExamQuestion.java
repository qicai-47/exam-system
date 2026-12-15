package com.liangxuecai.examsystem.exam;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

import com.liangxuecai.examsystem.question.QuestionType;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import org.hibernate.annotations.BatchSize;

@Entity
@Table(name = "exam_question")
public class ExamQuestion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "exam_id", nullable = false)
    private Long examId;

    @Column(name = "source_question_id")
    private Long sourceQuestionId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private QuestionType type;

    @Column(nullable = false, columnDefinition = "text")
    private String stem;

    @Column(columnDefinition = "text")
    private String explanation;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal score;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder;

    @OneToMany(cascade = CascadeType.ALL, orphanRemoval = true)
    @JoinColumn(name = "exam_question_id", nullable = false)
    @OrderBy("sortOrder ASC")
    @BatchSize(size = 50)
    private List<ExamQuestionOption> options = new ArrayList<>();

    protected ExamQuestion() {
    }

    public ExamQuestion(Long examId, Long sourceQuestionId, QuestionType type, String stem,
                        String explanation, BigDecimal score, int sortOrder) {
        this.examId = examId;
        this.sourceQuestionId = sourceQuestionId;
        this.type = type;
        this.stem = stem;
        this.explanation = explanation;
        this.score = score;
        this.sortOrder = sortOrder;
    }

    public Long getId() {
        return id;
    }

    public Long getExamId() {
        return examId;
    }

    public Long getSourceQuestionId() {
        return sourceQuestionId;
    }

    public QuestionType getType() {
        return type;
    }

    public String getStem() {
        return stem;
    }

    public String getExplanation() {
        return explanation;
    }

    public BigDecimal getScore() {
        return score;
    }

    public void setScore(BigDecimal score) {
        this.score = score;
    }

    public int getSortOrder() {
        return sortOrder;
    }

    public void setSortOrder(int sortOrder) {
        this.sortOrder = sortOrder;
    }

    public List<ExamQuestionOption> getOptions() {
        return options;
    }
}
