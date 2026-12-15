package com.liangxuecai.examsystem.user;

import com.liangxuecai.examsystem.auth.AppUserPrincipal;
import com.liangxuecai.examsystem.common.PageResponse;
import com.liangxuecai.examsystem.common.Paging;
import com.liangxuecai.examsystem.user.dto.AdminUserResponse;
import com.liangxuecai.examsystem.user.dto.CreateUserRequest;
import com.liangxuecai.examsystem.user.dto.ResetPasswordRequest;
import com.liangxuecai.examsystem.user.dto.UpdateUserRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/users")
public class UserAdminController {

    private final UserAdminService userAdminService;

    public UserAdminController(UserAdminService userAdminService) {
        this.userAdminService = userAdminService;
    }

    @GetMapping
    public PageResponse<AdminUserResponse> list(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) UserRole role,
            @RequestParam(required = false) Boolean enabled,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        Paging.validate(page, size);
        return userAdminService.listUsers(keyword, role, enabled, page, size);
    }

    @PostMapping
    public ResponseEntity<AdminUserResponse> create(@Valid @RequestBody CreateUserRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(userAdminService.createUser(request));
    }

    @PatchMapping("/{id}")
    public AdminUserResponse update(@PathVariable Long id,
                                    @Valid @RequestBody UpdateUserRequest request,
                                    @AuthenticationPrincipal AppUserPrincipal actor) {
        return userAdminService.updateUser(id, request, actor.id());
    }

    @PostMapping("/{id}/reset-password")
    public ResponseEntity<Void> resetPassword(@PathVariable Long id,
                                              @Valid @RequestBody ResetPasswordRequest request) {
        userAdminService.resetPassword(id, request.newPassword());
        return ResponseEntity.noContent().build();
    }
}
