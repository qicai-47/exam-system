package com.liangxuecai.examsystem.user;

import java.util.Optional;
import java.util.List;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AppUserRepository extends JpaRepository<AppUser, Long>, JpaSpecificationExecutor<AppUser> {

    Optional<AppUser> findByUsername(String username);

    boolean existsByUsername(String username);

    boolean existsByRole(UserRole role);

    long countByRoleAndEnabledTrue(UserRole role);

    long countByRoleAndEnabledTrueAndIdNot(UserRole role, Long id);

    /**
     * 串行化对“启用管理员集合”的变更。两个管理员并发互相降级时，
     * 后到事务会基于前者已提交的结果重新统计，从而保住最后一个启用的管理员。
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from AppUser u where u.role = :role and u.enabled = true order by u.id")
    List<AppUser> findEnabledByRoleForUpdate(@Param("role") UserRole role);
}
