package com.liangxuecai.examsystem.user.dto;

import com.liangxuecai.examsystem.user.UserRole;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record CreateUserRequest(
        @NotBlank(message = "用户名不能为空")
        @Size(max = 50, message = "用户名不能超过 50 个字符")
        String username,

        @NotBlank(message = "显示名不能为空")
        @Size(max = 100, message = "显示名不能超过 100 个字符")
        String displayName,

        @NotBlank(message = "密码不能为空")
        @Size(min = 8, max = 72, message = "密码长度必须在 8 到 72 个字符之间")
        String password,

        @NotNull(message = "角色不能为空")
        UserRole role) {
}
