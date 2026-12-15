package com.liangxuecai.examsystem.auth;

import com.liangxuecai.examsystem.user.UserRole;

public record AuthUserResponse(
        Long id,
        String username,
        String displayName,
        UserRole role) {

    public static AuthUserResponse from(AppUserPrincipal principal) {
        return new AuthUserResponse(
                principal.id(),
                principal.username(),
                principal.displayName(),
                principal.role());
    }
}
