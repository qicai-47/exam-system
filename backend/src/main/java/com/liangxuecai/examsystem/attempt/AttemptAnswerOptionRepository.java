package com.liangxuecai.examsystem.attempt;

import java.util.List;
import java.util.Collection;

import org.springframework.data.jpa.repository.JpaRepository;

public interface AttemptAnswerOptionRepository
        extends JpaRepository<AttemptAnswerOption, AttemptAnswerOptionId> {

    List<AttemptAnswerOption> findByAttemptId(Long attemptId);

    List<AttemptAnswerOption> findByAttemptIdAndExamQuestionId(Long attemptId, Long examQuestionId);

    List<AttemptAnswerOption> findByAttemptIdIn(Collection<Long> attemptIds);
}
