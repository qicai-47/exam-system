package com.liangxuecai.examsystem.user.dto;

import java.time.Instant;

import com.liangxuecai.examsystem.user.AppUser;
import com.liangxuecai.examsystem.user.UserRole;

public record AdminUserResponse(
        Long id,
        String username,
        String displayName,
        UserRole role,
        boolean enabled,
        Instant createdAt,
        Instant updatedAt) {

    public static AdminUserResponse from(AppUser user) {
        return new AdminUserResponse(
                user.getId(),
                user.getUsername(),
                user.getDisplayName(),
                user.getRole(),
                user.isEnabled(),
                user.getCreatedAt(),
                user.getUpdatedAt());
    }
}
