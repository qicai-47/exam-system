package com.liangxuecai.examsystem.user;

import com.liangxuecai.examsystem.config.AdminProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * Creates the first administrator from APP_ADMIN_USERNAME / APP_ADMIN_PASSWORD.
 * Once any administrator exists, the environment values are ignored.
 */
@Component
public class AdminAccountInitializer implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(AdminAccountInitializer.class);

    private final AppUserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final AdminProperties adminProperties;

    public AdminAccountInitializer(AppUserRepository userRepository,
                                   PasswordEncoder passwordEncoder,
                                   AdminProperties adminProperties) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.adminProperties = adminProperties;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (userRepository.existsByRole(UserRole.ADMIN)) {
            return;
        }

        String rawUsername = adminProperties.username();
        String password = adminProperties.password();
        if (rawUsername == null || rawUsername.isBlank() || password == null || password.isBlank()) {
            throw new IllegalStateException(
                    "未找到管理员账号。请在 .env 中设置 APP_ADMIN_USERNAME 和 APP_ADMIN_PASSWORD 后重启。");
        }

        String username = AccountRules.normalizeUsername(rawUsername);
        String usernameProblem = AccountRules.usernameProblem(username);
        if (usernameProblem != null) {
            throw new IllegalStateException("APP_ADMIN_USERNAME 不合法：" + usernameProblem);
        }
        String passwordProblem = AccountRules.passwordProblem(password);
        if (passwordProblem != null) {
            throw new IllegalStateException("APP_ADMIN_PASSWORD 不合法：" + passwordProblem);
        }
        if (userRepository.existsByUsername(username)) {
            throw new IllegalStateException(
                    "无法创建初始管理员：用户名 '" + username + "' 已被一个非管理员账号占用。");
        }

        AppUser admin = new AppUser(
                username,
                passwordEncoder.encode(password),
                "管理员",
                UserRole.ADMIN,
                true);
        userRepository.save(admin);
        log.info("Created initial administrator account '{}'", username);
    }
}
