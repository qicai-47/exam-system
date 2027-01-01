package com.liangxuecai.examsystem;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.liangxuecai.examsystem.user.UserRole;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class TeacherOverviewIntegrationTests extends ApiTestSupport {

    @Test
    void teacherSeesOnlyEnabledStudentAccountsAndOtherRolesAreForbidden() throws Exception {
        createUser("overview.student1", "StudentPass1!", UserRole.STUDENT, true);
        createUser("overview.student2", "StudentPass1!", UserRole.STUDENT, false);
        createUser("overview.teacher1", "TeacherPass1!", UserRole.TEACHER, true);
        LoginResult teacher = login("overview.teacher1", "TeacherPass1!");

        getAs(teacher.session(), "/api/teacher/overview")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.studentCount").value(1));

        LoginResult admin = loginAsSeededAdmin();
        getAs(admin.session(), "/api/teacher/overview")
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));

        LoginResult student = login("overview.student1", "StudentPass1!");
        getAs(student.session(), "/api/teacher/overview")
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));

        mockMvc.perform(get("/api/teacher/overview"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
    }
}
