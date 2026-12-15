package com.liangxuecai.examsystem;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.liangxuecai.examsystem.config.AdminProperties;
import com.liangxuecai.examsystem.user.AdminAccountInitializer;
import com.liangxuecai.examsystem.user.AppUser;
import com.liangxuecai.examsystem.user.AppUserRepository;
import com.liangxuecai.examsystem.user.UserRole;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.boot.ApplicationArguments;
import org.springframework.security.crypto.password.PasswordEncoder;

class AdminAccountInitializerTests {

    private AppUserRepository userRepository;
    private PasswordEncoder passwordEncoder;
    private ApplicationArguments arguments;

    @BeforeEach
    void setUp() {
        userRepository = mock(AppUserRepository.class);
        passwordEncoder = mock(PasswordEncoder.class);
        arguments = mock(ApplicationArguments.class);
    }

    @Test
    void createsAdminWhenNoneExistsAndCredentialsProvided() {
        when(userRepository.existsByRole(UserRole.ADMIN)).thenReturn(false);
        when(userRepository.existsByUsername("admin")).thenReturn(false);
        when(passwordEncoder.encode("Sup3rSecret!")).thenReturn("encoded-password");

        initializer(" Admin ", "Sup3rSecret!").run(arguments);

        ArgumentCaptor<AppUser> captor = ArgumentCaptor.forClass(AppUser.class);
        verify(userRepository).save(captor.capture());
        AppUser saved = captor.getValue();
        assertThat(saved.getUsername()).isEqualTo("admin");
        assertThat(saved.getDisplayName()).isEqualTo("管理员");
        assertThat(saved.getRole()).isEqualTo(UserRole.ADMIN);
        assertThat(saved.isEnabled()).isTrue();
        assertThat(saved.getPasswordHash()).isEqualTo("encoded-password");
        verify(passwordEncoder).encode("Sup3rSecret!");
    }

    @Test
    void skipsWhenAnAdminAlreadyExists() {
        when(userRepository.existsByRole(UserRole.ADMIN)).thenReturn(true);

        initializer("", "").run(arguments);

        verify(userRepository, never()).save(any());
        verifyNoInteractions(passwordEncoder);
    }

    @Test
    void failsWhenNoAdminExistsAndCredentialsAreMissing() {
        when(userRepository.existsByRole(UserRole.ADMIN)).thenReturn(false);

        assertThatThrownBy(() -> initializer("", "").run(arguments))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("APP_ADMIN_USERNAME");

        verify(userRepository, never()).save(any());
    }

    @Test
    void failsWhenUsernameIsTakenByNonAdmin() {
        when(userRepository.existsByRole(UserRole.ADMIN)).thenReturn(false);
        when(userRepository.existsByUsername("admin")).thenReturn(true);

        assertThatThrownBy(() -> initializer("admin", "Sup3rSecret!").run(arguments))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("已被一个非管理员账号占用");

        verify(userRepository, never()).save(any());
    }

    @Test
    void rejectsPasswordThatIsTooLongInUtf8Bytes() {
        when(userRepository.existsByRole(UserRole.ADMIN)).thenReturn(false);

        assertThatThrownBy(() -> initializer("admin", "密".repeat(25)).run(arguments))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("APP_ADMIN_PASSWORD");

        verify(userRepository, never()).save(any());
    }

    private AdminAccountInitializer initializer(String username, String password) {
        return new AdminAccountInitializer(
                userRepository,
                passwordEncoder,
                new AdminProperties(username, password));
    }
}
