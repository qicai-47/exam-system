package com.liangxuecai.examsystem.attempt;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import jakarta.persistence.LockModeType;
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
}
