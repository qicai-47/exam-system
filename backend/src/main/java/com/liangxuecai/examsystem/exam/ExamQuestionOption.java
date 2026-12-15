package com.liangxuecai.examsystem.exam;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "exam_question_option")
public class ExamQuestionOption {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "option_key", nullable = false, length = 4)
    private String optionKey;

    @Column(nullable = false, columnDefinition = "text")
    private String content;

    @Column(name = "is_correct", nullable = false)
    private boolean correct;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder;

    protected ExamQuestionOption() {
    }

    public ExamQuestionOption(String optionKey, String content, boolean correct, int sortOrder) {
        this.optionKey = optionKey;
        this.content = content;
        this.correct = correct;
        this.sortOrder = sortOrder;
    }

    public Long getId() {
        return id;
    }

    public String getOptionKey() {
        return optionKey;
    }

    public String getContent() {
        return content;
    }

    public boolean isCorrect() {
        return correct;
    }

    public int getSortOrder() {
        return sortOrder;
    }
}
