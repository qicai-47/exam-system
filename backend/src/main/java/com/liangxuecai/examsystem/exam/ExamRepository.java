package com.liangxuecai.examsystem.exam;

import java.util.Optional;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ExamRepository extends JpaRepository<Exam, Long>, JpaSpecificationExecutor<Exam> {

    Optional<Exam> findByIdAndOwnerId(Long id, Long ownerId);

    boolean existsByOwnerIdAndTitle(Long ownerId, String title);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select e from Exam e where e.id = :id")
    Optional<Exam> findByIdForUpdate(@Param("id") Long id);

    /**
     * 草稿修改与发布使用同一把考试行锁：同一场考试的并发写操作被串行化，
     * 避免“读到 DRAFT 后另一事务已发布”的检查-写入竞态。
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select e from Exam e where e.id = :id and e.ownerId = :ownerId")
    Optional<Exam> findByIdAndOwnerIdForUpdate(@Param("id") Long id, @Param("ownerId") Long ownerId);
}
