package com.liangxuecai.examsystem.exam;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import com.liangxuecai.examsystem.exam.dto.ExamQuestionStats;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ExamQuestionRepository extends JpaRepository<ExamQuestion, Long> {

    List<ExamQuestion> findByExamIdOrderBySortOrderAsc(Long examId);

    Optional<ExamQuestion> findByIdAndExamId(Long id, Long examId);

    boolean existsByExamIdAndSourceQuestionId(Long examId, Long sourceQuestionId);

    @Query("""
            select new com.liangxuecai.examsystem.exam.dto.ExamQuestionStats(
                q.examId, count(q), sum(q.score))
            from ExamQuestion q
            where q.examId in :examIds
            group by q.examId
            """)
    List<ExamQuestionStats> summarizeByExamIds(@Param("examIds") Collection<Long> examIds);
}
