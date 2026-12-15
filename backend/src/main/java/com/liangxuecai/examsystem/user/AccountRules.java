package com.liangxuecai.examsystem.user;

import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Account rules shared by admin user management and initial-admin bootstrap.
 */
public final class AccountRules {

    public static final int USERNAME_MIN_LENGTH = 3;
    public static final int USERNAME_MAX_LENGTH = 50;
    public static final int PASSWORD_MIN_LENGTH = 8;
    public static final int PASSWORD_MAX_LENGTH = 72;
    public static final int PASSWORD_MAX_UTF8_BYTES = 72;

    private static final Pattern USERNAME_PATTERN = Pattern.compile("^[a-z0-9][a-z0-9._-]{2,49}$");

    private AccountRules() {
    }

    public static String normalizeUsername(String raw) {
        return raw == null ? null : raw.trim().toLowerCase(Locale.ROOT);
    }

    /**
     * @param username the normalized username
     * @return a Chinese error message, or null when valid
     */
    public static String usernameProblem(String username) {
        if (username == null || username.isEmpty()) {
            return "用户名不能为空";
        }
        if (username.length() < USERNAME_MIN_LENGTH || username.length() > USERNAME_MAX_LENGTH) {
            return "用户名长度必须在 3 到 50 个字符之间";
        }
        if (!USERNAME_PATTERN.matcher(username).matches()) {
            return "用户名只能包含小写字母、数字、点、下划线和短横线，且必须以字母或数字开头";
        }
        return null;
    }

    /**
     * @return a Chinese error message, or null when valid
     */
    public static String passwordProblem(String password) {
        if (password == null || password.isBlank()) {
            return "密码不能为空";
        }
        if (password.length() < PASSWORD_MIN_LENGTH || password.length() > PASSWORD_MAX_LENGTH) {
            return "密码长度必须在 8 到 72 个字符之间";
        }
        if (password.getBytes(StandardCharsets.UTF_8).length > PASSWORD_MAX_UTF8_BYTES) {
            return "密码的 UTF-8 编码长度不能超过 72 字节";
        }
        return null;
    }
}
