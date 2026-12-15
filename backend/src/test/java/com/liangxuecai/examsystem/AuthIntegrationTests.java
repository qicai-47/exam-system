package com.liangxuecai.examsystem;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;

import com.liangxuecai.examsystem.user.UserRole;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class AuthIntegrationTests extends ApiTestSupport {

    @Test
    void csrfEndpointReturnsTokenAndCookie() throws Exception {
        CsrfPair csrf = fetchCsrf();

        assertThat(csrf.token()).isNotBlank();
        assertThat(csrf.headerName()).isEqualTo("X-XSRF-TOKEN");
        assertThat(csrf.cookie().getName()).isEqualTo("XSRF-TOKEN");
    }

    @Test
    void loginWithoutCsrfTokenIsRejected() throws Exception {
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(credentialsJson(adminProperties.username(), adminProperties.password())))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("CSRF_INVALID"));
    }

    @Test
    void seededAdminCanLoginAndReadMe() throws Exception {
        LoginResult login = loginAsSeededAdmin();

        mockMvc.perform(get("/api/auth/me").session(login.session()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value(seededAdmin().getUsername()))
                .andExpect(jsonPath("$.displayName").value("管理员"))
                .andExpect(jsonPath("$.role").value("ADMIN"))
                .andExpect(jsonPath("$.password").doesNotExist())
                .andExpect(jsonPath("$.passwordHash").doesNotExist());
    }

    @Test
    void loginWithWrongPasswordReturnsGenericUnauthorized() throws Exception {
        CsrfPair csrf = fetchCsrf();

        mockMvc.perform(withCsrf(post("/api/auth/login"), csrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(credentialsJson(adminProperties.username(), "wrong-password")))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));
    }

    @Test
    void disabledUserCannotLogin() throws Exception {
        createUser("disabled.user", "DisabledPass1!", UserRole.STUDENT, false);
        CsrfPair csrf = fetchCsrf();

        mockMvc.perform(withCsrf(post("/api/auth/login"), csrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(credentialsJson("disabled.user", "DisabledPass1!")))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));
    }

    @Test
    void meRequiresAuthentication() throws Exception {
        mockMvc.perform(get("/api/auth/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
    }

    @Test
    void logoutInvalidatesSession() throws Exception {
        LoginResult login = loginAsSeededAdmin();
        CsrfPair csrf = fetchCsrf();

        mockMvc.perform(withCsrf(post("/api/auth/logout"), csrf).session(login.session()))
                .andExpect(status().isNoContent());

        assertThat(login.session().isInvalid()).isTrue();
        mockMvc.perform(get("/api/auth/me"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void adminEndpointsRequireAdminRole() throws Exception {
        LoginResult adminLogin = loginAsSeededAdmin();
        createUser("teacher.role", "TeacherPass1!", UserRole.TEACHER, true);
        createUser("student.role", "StudentPass1!", UserRole.STUDENT, true);
        LoginResult teacherLogin = login("teacher.role", "TeacherPass1!");
        LoginResult studentLogin = login("student.role", "StudentPass1!");

        mockMvc.perform(get("/api/admin/users").session(adminLogin.session()))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/admin/users").session(teacherLogin.session()))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));

        mockMvc.perform(get("/api/admin/users").session(studentLogin.session()))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));

        mockMvc.perform(get("/api/admin/users"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
    }
}
