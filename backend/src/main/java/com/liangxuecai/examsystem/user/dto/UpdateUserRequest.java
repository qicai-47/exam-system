package com.liangxuecai.examsystem.user.dto;

import com.liangxuecai.examsystem.user.UserRole;

import jakarta.validation.constraints.Size;

public record UpdateUserRequest(
        @Size(max = 100, message = "显示名不能超过 100 个字符")
        String displayName,

        UserRole role,

        Boolean enabled) {
}
