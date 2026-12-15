package com.liangxuecai.examsystem;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.HashMap;
import java.util.Map;

import com.liangxuecai.examsystem.user.AppUser;
import com.liangxuecai.examsystem.user.UserRole;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class AdminUserIntegrationTests extends ApiTestSupport {

    @Test
    void adminCanCreateUserAndDuplicateUsernameIsRejected() throws Exception {
        LoginResult admin = loginAsSeededAdmin();
        CsrfPair csrf = fetchCsrf();
        String createBody = objectMapper.writeValueAsString(Map.of(
                "username", " Teacher.One ",
                "displayName", " 王老师 ",
                "password", "TeacherPass1!",
                "role", "TEACHER"));

        sendJson(admin.session(), HttpMethod.POST, "/api/admin/users", createBody, csrf)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.username").value("teacher.one"))
                .andExpect(jsonPath("$.displayName").value("王老师"))
                .andExpect(jsonPath("$.role").value("TEACHER"))
                .andExpect(jsonPath("$.enabled").value(true))
                .andExpect(jsonPath("$.password").doesNotExist())
                .andExpect(jsonPath("$.passwordHash").doesNotExist());

        AppUser saved = userRepository.findByUsername("teacher.one").orElseThrow();
        assertThat(saved.getPasswordHash()).isNotEqualTo("TeacherPass1!");
        assertThat(passwordEncoder.matches("TeacherPass1!", saved.getPasswordHash())).isTrue();

        String duplicateBody = objectMapper.writeValueAsString(Map.of(
                "username", "TEACHER.ONE",
                "displayName", "重复账号",
                "password", "TeacherPass1!",
                "role", "STUDENT"));
        sendJson(admin.session(), HttpMethod.POST, "/api/admin/users", duplicateBody, csrf)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("USERNAME_TAKEN"));

        LoginResult newUserLogin = login("Teacher.One", "TeacherPass1!");
        getAs(newUserLogin.session(), "/api/auth/me")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("teacher.one"))
                .andExpect(jsonPath("$.role").value("TEACHER"));
    }

    @Test
    void createUserValidatesInput() throws Exception {
        LoginResult admin = loginAsSeededAdmin();
        CsrfPair csrf = fetchCsrf();

        String invalidUsername = objectMapper.writeValueAsString(Map.of(
                "username", "bad name",
                "displayName", "Bad Name",
                "password", "Password1!",
                "role", "STUDENT"));
        sendJson(admin.session(), HttpMethod.POST, "/api/admin/users", invalidUsername, csrf)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("username"));

        String shortPassword = objectMapper.writeValueAsString(Map.of(
                "username", "short.password",
                "displayName", "Short Password",
                "password", "short",
                "role", "STUDENT"));
        sendJson(admin.session(), HttpMethod.POST, "/api/admin/users", shortPassword, csrf)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("password"));

        String tooManyUtf8Bytes = objectMapper.writeValueAsString(Map.of(
                "username", "long.password",
                "displayName", "Long Password",
                "password", "密".repeat(25),
                "role", "STUDENT"));
        sendJson(admin.session(), HttpMethod.POST, "/api/admin/users", tooManyUtf8Bytes, csrf)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("password"));

        Map<String, Object> missingRole = new HashMap<>();
        missingRole.put("username", "missing.role");
        missingRole.put("displayName", "Missing Role");
        missingRole.put("password", "Password1!");
        sendJson(admin.session(), HttpMethod.POST, "/api/admin/users",
                        objectMapper.writeValueAsString(missingRole), csrf)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("role"));
    }

    @Test
    void adminCanFilterAndPageUsersWithoutExposingPasswordHashes() throws Exception {
        LoginResult admin = loginAsSeededAdmin();
        createUser("listing.student1", "列表学生一", "Password1!", UserRole.STUDENT, true);
        createUser("listing.student2", "列表学生二", "Password1!", UserRole.STUDENT, false);
        createUser("listing.teacher1", "列表教师", "Password1!", UserRole.TEACHER, true);
        createUser("searchdisplay.user", "SearchDisplay Target", "Password1!", UserRole.STUDENT, true);

        getAs(admin.session(), "/api/admin/users?keyword=listing&role=STUDENT&enabled=true")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].username").value("listing.student1"))
                .andExpect(content().string(not(containsString("passwordHash"))))
                .andExpect(content().string(not(containsString("\"password\""))));

        getAs(admin.session(), "/api/admin/users?keyword=listing&role=STUDENT&enabled=false")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].username").value("listing.student2"));

        getAs(admin.session(), "/api/admin/users?keyword=listing&role=TEACHER")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1));

        getAs(admin.session(), "/api/admin/users?keyword=listing&size=2&page=0")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(3))
                .andExpect(jsonPath("$.items.length()").value(2));

        getAs(admin.session(), "/api/admin/users?keyword=listing&size=2&page=1")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(3))
                .andExpect(jsonPath("$.items.length()").value(1));

        getAs(admin.session(), "/api/admin/users?keyword=searchdisplay")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].displayName").value("SearchDisplay Target"));

        getAs(admin.session(), "/api/admin/users?keyword=listing&size=101")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("size"));

        getAs(admin.session(), "/api/admin/users?keyword=listing&page=-1")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("page"));

        getAs(admin.session(), "/api/admin/users?role=OWNER")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("role"));
    }

    @Test
    void adminCanUpdateUserButCannotDisableOrDemoteSelf() throws Exception {
        LoginResult admin = loginAsSeededAdmin();
        AppUser target = createUser("update.target", "Update Target", "Password1!", UserRole.STUDENT, true);
        AppUser tempAdminUser = createUser("temp.admin", "Temp Admin", "TempAdminPass1!", UserRole.ADMIN, true);
        LoginResult tempAdmin = login("temp.admin", "TempAdminPass1!");
        CsrfPair csrf = fetchCsrf();

        String updateBody = objectMapper.writeValueAsString(Map.of(
                "displayName", " 修改后 ",
                "role", "TEACHER",
                "enabled", false));
        sendJson(admin.session(), HttpMethod.PATCH, "/api/admin/users/" + target.getId(), updateBody, csrf)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("修改后"))
                .andExpect(jsonPath("$.role").value("TEACHER"))
                .andExpect(jsonPath("$.enabled").value(false));

        AppUser updated = userRepository.findById(target.getId()).orElseThrow();
        assertThat(updated.getDisplayName()).isEqualTo("修改后");
        assertThat(updated.getRole()).isEqualTo(UserRole.TEACHER);
        assertThat(updated.isEnabled()).isFalse();

        sendJson(tempAdmin.session(), HttpMethod.PATCH, "/api/admin/users/" + tempAdminUser.getId(),
                        "{\"enabled\":false}", csrf)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CANNOT_MODIFY_SELF"));

        sendJson(tempAdmin.session(), HttpMethod.PATCH, "/api/admin/users/" + tempAdminUser.getId(),
                        "{\"role\":\"STUDENT\"}", csrf)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CANNOT_MODIFY_SELF"));

        sendJson(tempAdmin.session(), HttpMethod.PATCH, "/api/admin/users/" + tempAdminUser.getId(),
                        "{\"displayName\":\"Temp Admin New\"}", csrf)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("Temp Admin New"));

        sendJson(admin.session(), HttpMethod.PATCH, "/api/admin/users/" + tempAdminUser.getId(),
                        "{\"displayName\":\"   \"}", csrf)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("displayName"));

        sendJson(admin.session(), HttpMethod.PATCH, "/api/admin/users/999999",
                        "{\"displayName\":\"Nobody\"}", csrf)
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    void disabledAdminWithStaleSessionCannotRemoveLastEnabledAdmin() throws Exception {
        createUser("temp.admin", "TempAdminPass1!", UserRole.ADMIN, true);
        LoginResult tempAdminLogin = login("temp.admin", "TempAdminPass1!");
        LoginResult seededAdminLogin = loginAsSeededAdmin();
        AppUser tempAdmin = userRepository.findByUsername("temp.admin").orElseThrow();
        AppUser seeded = seededAdmin();
        CsrfPair csrf = fetchCsrf();

        sendJson(seededAdminLogin.session(), HttpMethod.PATCH,
                        "/api/admin/users/" + tempAdmin.getId(), "{\"enabled\":false}", csrf)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled").value(false));

        // The existing session is not revalidated against the database (documented M2 limitation).
        getAs(tempAdminLogin.session(), "/api/auth/me")
                .andExpect(status().isOk());

        sendJson(tempAdminLogin.session(), HttpMethod.PATCH,
                        "/api/admin/users/" + seeded.getId(), "{\"enabled\":false}", csrf)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("LAST_ADMIN"));
    }

    @Test
    void adminCanResetPasswordAndOldPasswordStopsWorking() throws Exception {
        createUser("reset.user", "OldPass123!", UserRole.STUDENT, true);
        AppUser target = userRepository.findByUsername("reset.user").orElseThrow();
        LoginResult admin = loginAsSeededAdmin();
        CsrfPair csrf = fetchCsrf();

        sendJson(admin.session(), HttpMethod.POST,
                        "/api/admin/users/" + target.getId() + "/reset-password",
                        "{\"newPassword\":\"NewPass123!\"}", csrf)
                .andExpect(status().isNoContent());

        AppUser updated = userRepository.findById(target.getId()).orElseThrow();
        assertThat(passwordEncoder.matches("NewPass123!", updated.getPasswordHash())).isTrue();
        assertThat(passwordEncoder.matches("OldPass123!", updated.getPasswordHash())).isFalse();

        mockMvc.perform(withCsrf(post("/api/auth/login"), csrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(credentialsJson("reset.user", "OldPass123!")))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));

        LoginResult newLogin = login("reset.user", "NewPass123!");
        getAs(newLogin.session(), "/api/auth/me")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("reset.user"));

        sendJson(admin.session(), HttpMethod.POST,
                        "/api/admin/users/" + target.getId() + "/reset-password",
                        "{\"newPassword\":\"short\"}", csrf)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("newPassword"));

        sendJson(admin.session(), HttpMethod.POST,
                        "/api/admin/users/999999/reset-password",
                        "{\"newPassword\":\"AnotherPass1!\"}", csrf)
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }
}
