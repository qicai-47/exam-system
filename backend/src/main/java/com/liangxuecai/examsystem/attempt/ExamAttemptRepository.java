package com.liangxuecai.examsystem.attempt;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ExamAttemptRepository extends JpaRepository<ExamAttempt, Long> {

    Optional<ExamAttempt> findByExamIdAndStudentId(Long examId, Long studentId);

    List<ExamAttempt> findByStudentIdAndExamIdIn(Long studentId, Collection<Long> examIds);

    Optional<ExamAttempt> findByIdAndStudentId(Long id, Long studentId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from ExamAttempt a where a.id = :id and a.studentId = :studentId")
    Optional<ExamAttempt> lockOwnedById(@Param("id") Long id, @Param("studentId") Long studentId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from ExamAttempt a where a.id = :id")
    Optional<ExamAttempt> lockById(@Param("id") Long id);

    @Query("""
            select a.id
            from ExamAttempt a
            where a.status = :status and a.deadlineAt <= :now
            order by a.deadlineAt asc
            """)
    List<Long> findOverdueAttemptIds(@Param("status") AttemptStatus status,
                                     @Param("now") Instant now,
                                     Pageable pageable);

    @Query("select a from ExamAttempt a where a.examId = :examId")
    Page<ExamAttempt> findPageByExamId(@Param("examId") Long examId, Pageable pageable);

    @Query("select a from ExamAttempt a where a.examId = :examId")
    List<ExamAttempt> findAllByExamId(@Param("examId") Long examId);

    @Query("""
            select a.id
            from ExamAttempt a
            where a.examId = :examId and a.status = :status and a.deadlineAt <= :now
            order by a.deadlineAt asc
            """)
    List<Long> findOverdueAttemptIdsForExam(@Param("examId") Long examId,
                                            @Param("status") AttemptStatus status,
                                            @Param("now") Instant now);
}
