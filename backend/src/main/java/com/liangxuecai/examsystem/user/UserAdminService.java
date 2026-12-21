package com.liangxuecai.examsystem.user;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import com.liangxuecai.examsystem.common.ApiException;
import com.liangxuecai.examsystem.common.FieldViolation;
import com.liangxuecai.examsystem.common.PageResponse;
import com.liangxuecai.examsystem.user.dto.AdminUserResponse;
import com.liangxuecai.examsystem.user.dto.CreateUserRequest;
import com.liangxuecai.examsystem.user.dto.UpdateUserRequest;
import jakarta.persistence.criteria.Predicate;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class UserAdminService {

    private final AppUserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public UserAdminService(AppUserRepository userRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional(readOnly = true)
    public PageResponse<AdminUserResponse> listUsers(String keyword, UserRole role, Boolean enabled,
                                                     int page, int size) {
        PageRequest pageable = PageRequest.of(
                page,
                size,
                Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id")));
        Page<AppUser> result = userRepository.findAll(specification(keyword, role, enabled), pageable);
        List<AdminUserResponse> items = result.getContent().stream()
                .map(AdminUserResponse::from)
                .toList();
        return new PageResponse<>(items, page, size, result.getTotalElements());
    }

    public AdminUserResponse createUser(CreateUserRequest request) {
        String username = AccountRules.normalizeUsername(request.username());
        String usernameProblem = AccountRules.usernameProblem(username);
        if (usernameProblem != null) {
            throw validation("username", usernameProblem);
        }
        String displayName = normalizeDisplayName(request.displayName());
        requireValidPassword(request.password(), "password");

        if (userRepository.existsByUsername(username)) {
            throw usernameTaken();
        }

        AppUser user = new AppUser(
                username,
                passwordEncoder.encode(request.password()),
                displayName,
                request.role(),
                true);
        try {
            return AdminUserResponse.from(userRepository.saveAndFlush(user));
        } catch (DataIntegrityViolationException ex) {
            throw usernameTaken();
        }
    }

    public AdminUserResponse updateUser(Long id, UpdateUserRequest request, Long actorId) {
        AppUser user = userRepository.findById(id).orElseThrow(UserAdminService::userNotFound);

        boolean changingRole = request.role() != null && request.role() != user.getRole();
        if (id.equals(actorId)) {
            if (changingRole) {
                throw new ApiException(HttpStatus.CONFLICT, "CANNOT_MODIFY_SELF", "不能修改自己的角色");
            }
            if (request.enabled() != null && !request.enabled()) {
                throw new ApiException(HttpStatus.CONFLICT, "CANNOT_MODIFY_SELF", "不能停用自己的账号");
            }
        }

        boolean removingEnabledAdmin = user.getRole() == UserRole.ADMIN
                && user.isEnabled()
                && ((request.role() != null && request.role() != UserRole.ADMIN)
                    || (request.enabled() != null && !request.enabled()));
        if (removingEnabledAdmin) {
            // 锁住当前启用的管理员集合，避免两个事务都看到“还有另一个管理员”而同时降级。
            long otherEnabledAdmins = userRepository.findEnabledByRoleForUpdate(UserRole.ADMIN).stream()
                    .filter(admin -> !admin.getId().equals(id))
                    .count();
            if (otherEnabledAdmins == 0) {
                throw new ApiException(HttpStatus.CONFLICT, "LAST_ADMIN", "不能移除最后一个启用的管理员");
            }
        }

        if (request.displayName() != null) {
            user.setDisplayName(normalizeDisplayName(request.displayName()));
        }
        if (request.role() != null) {
            user.setRole(request.role());
        }
        if (request.enabled() != null) {
            user.setEnabled(request.enabled());
        }
        return AdminUserResponse.from(userRepository.saveAndFlush(user));
    }

    public void resetPassword(Long id, String newPassword) {
        AppUser user = userRepository.findById(id).orElseThrow(UserAdminService::userNotFound);
        requireValidPassword(newPassword, "newPassword");
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        userRepository.saveAndFlush(user);
    }

    private Specification<AppUser> specification(String keyword, UserRole role, Boolean enabled) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (keyword != null && !keyword.isBlank()) {
                String escaped = keyword.trim().toLowerCase(Locale.ROOT)
                        .replace("\\", "\\\\")
                        .replace("%", "\\%")
                        .replace("_", "\\_");
                String pattern = "%" + escaped + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.<String>get("username")), pattern, '\\'),
                        cb.like(cb.lower(root.<String>get("displayName")), pattern, '\\')));
            }
            if (role != null) {
                predicates.add(cb.equal(root.get("role"), role));
            }
            if (enabled != null) {
                predicates.add(cb.equal(root.get("enabled"), enabled));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    private static String normalizeDisplayName(String raw) {
        String displayName = raw == null ? "" : raw.trim();
        if (displayName.isEmpty() || displayName.length() > 100) {
            throw validation("displayName", "显示名不能为空且不能超过 100 个字符");
        }
        return displayName;
    }

    private static void requireValidPassword(String password, String field) {
        String problem = AccountRules.passwordProblem(password);
        if (problem != null) {
            throw validation(field, problem);
        }
    }

    private static ApiException validation(String field, String message) {
        return new ApiException(
                HttpStatus.BAD_REQUEST,
                "VALIDATION_FAILED",
                "请求参数校验失败",
                List.of(new FieldViolation(field, message)));
    }

    private static ApiException usernameTaken() {
        return new ApiException(HttpStatus.CONFLICT, "USERNAME_TAKEN", "用户名已被占用");
    }

    private static ApiException userNotFound() {
        return new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "用户不存在");
    }
}
