package com.liangxuecai.examsystem;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import com.jayway.jsonpath.JsonPath;
import com.liangxuecai.examsystem.common.ApiException;
import com.liangxuecai.examsystem.exam.ExamQuestionRepository;
import com.liangxuecai.examsystem.exam.ExamRepository;
import com.liangxuecai.examsystem.exam.ExamService;
import com.liangxuecai.examsystem.exam.ExamStatus;
import com.liangxuecai.examsystem.exam.dto.AddExamQuestionRequest;
import com.liangxuecai.examsystem.exam.dto.ExamDetailResponse;
import com.liangxuecai.examsystem.exam.dto.ExamQuestionResponse;
import com.liangxuecai.examsystem.user.AppUser;
import com.liangxuecai.examsystem.user.AppUserRepository;
import com.liangxuecai.examsystem.user.UserAdminService;
import com.liangxuecai.examsystem.user.UserRole;
import com.liangxuecai.examsystem.user.dto.AdminUserResponse;
import com.liangxuecai.examsystem.user.dto.UpdateUserRequest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MvcResult;

/**
 * Real PostgreSQL concurrency tests. Deliberately not @Transactional: worker threads
 * need separate transactions and must observe each other's committed rows.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = "app.test.isolation=hardening-concurrency")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class HardeningConcurrencyIntegrationTests extends ApiTestSupport {

    @Autowired
    private ExamService examService;
    @Autowired
    private ExamRepository examRepository;
    @Autowired
    private ExamQuestionRepository examQuestionRepository;
    @Autowired
    private UserAdminService userAdminService;
    @Autowired
    private AppUserRepository appUserRepository;

    @Test
    void concurrentPublishAndAddQuestionNeverLeaveDraftMutationAfterPublish() throws Exception {
        Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
        AppUser teacherUser = createUser("hardening.race.teacher", "TeacherPass1!", UserRole.TEACHER, true);
        LoginResult teacher = login("hardening.race.teacher", "TeacherPass1!");
        CsrfPair csrf = fetchCsrf();
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            for (int round = 0; round < 8; round++) {
                long firstQuestion = createBankQuestion(teacher, csrf, "race-q1-" + round);
                long secondQuestion = createBankQuestion(teacher, csrf, "race-q2-" + round);
                long examId = createExam(teacher, csrf, now, "hardening race exam " + round);
                addQuestionToExam(teacher, csrf, examId, firstQuestion);

                CountDownLatch ready = new CountDownLatch(2);
                CountDownLatch go = new CountDownLatch(1);
                Callable<ExamDetailResponse> publish = () -> {
                    ready.countDown();
                    go.await();
                    return examService.publishExam(examId, teacherUser.getId());
                };
                Callable<ExamQuestionResponse> add = () -> {
                    ready.countDown();
                    go.await();
                    return examService.addQuestion(
                            examId, new AddExamQuestionRequest(secondQuestion, new BigDecimal("5.00")),
                            teacherUser.getId());
                };
                Future<ExamDetailResponse> publishFuture = pool.submit(publish);
                Future<ExamQuestionResponse> addFuture = pool.submit(add);
                assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
                go.countDown();

                ExamDetailResponse published = publishFuture.get(15, TimeUnit.SECONDS);
                Throwable addFailure = null;
                boolean addSucceeded = false;
                try {
                    addFuture.get(15, TimeUnit.SECONDS);
                    addSucceeded = true;
                } catch (ExecutionException ex) {
                    addFailure = ex.getCause();
                }

                assertThat(published.status()).isEqualTo(ExamStatus.PUBLISHED);
                assertThat(examRepository.findById(examId).orElseThrow().getStatus()).isEqualTo(ExamStatus.PUBLISHED);
                int finalQuestions = examQuestionRepository.findByExamIdOrderBySortOrderAsc(examId).size();
                if (addSucceeded) {
                    // Legal linearization: add committed first, then publish observed the complete two-question paper.
                    assertThat(finalQuestions).isEqualTo(2);
                } else {
                    // Legal linearization: publish committed first, then the late draft mutation is rejected.
                    assertThat(addFailure).isInstanceOf(ApiException.class);
                    assertThat(((ApiException) addFailure).getCode()).isEqualTo("EXAM_NOT_DRAFT");
                    assertThat(finalQuestions).isEqualTo(1);
                }
            }
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void concurrentAdminsCannotBothRemoveTheLastEnabledAdministrator() throws Exception {
        AppUser first = seededAdmin();
        AppUser second = createUser("second.concurrent.admin", "AdminPass2!", UserRole.ADMIN, true);
        List<AppUser> initialAdmins = appUserRepository.findAll().stream()
                .filter(user -> user.getRole() == UserRole.ADMIN && user.isEnabled())
                .toList();
        assertThat(initialAdmins).hasSize(2);

        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch go = new CountDownLatch(1);
        UpdateUserRequest demote = new UpdateUserRequest(null, UserRole.STUDENT, null);
        try {
            Callable<AdminUserResponse> firstDemotesSecond = () -> {
                ready.countDown();
                go.await();
                return userAdminService.updateUser(second.getId(), demote, first.getId());
            };
            Callable<AdminUserResponse> secondDemotesFirst = () -> {
                ready.countDown();
                go.await();
                return userAdminService.updateUser(first.getId(), demote, second.getId());
            };
            Future<AdminUserResponse> firstFuture = pool.submit(firstDemotesSecond);
            Future<AdminUserResponse> secondFuture = pool.submit(secondDemotesFirst);
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            go.countDown();

            int successes = 0;
            int lastAdminRejections = 0;
            for (Future<AdminUserResponse> future : List.of(firstFuture, secondFuture)) {
                try {
                    AdminUserResponse response = future.get(15, TimeUnit.SECONDS);
                    assertThat(response.role()).isEqualTo(UserRole.STUDENT);
                    successes++;
                } catch (ExecutionException ex) {
                    assertThat(ex.getCause()).isInstanceOf(ApiException.class);
                    ApiException api = (ApiException) ex.getCause();
                    assertThat(api.getCode()).isEqualTo("LAST_ADMIN");
                    assertThat(api.getStatus()).isEqualTo(org.springframework.http.HttpStatus.CONFLICT);
                    lastAdminRejections++;
                }
            }
            assertThat(successes).isEqualTo(1);
            assertThat(lastAdminRejections).isEqualTo(1);
        } finally {
            pool.shutdownNow();
        }

        List<AppUser> remainingAdmins = appUserRepository.findAll().stream()
                .filter(user -> user.getRole() == UserRole.ADMIN && user.isEnabled())
                .toList();
        assertThat(remainingAdmins).hasSize(1);
    }

    private long createBankQuestion(LoginResult teacher, CsrfPair csrf, String stem) throws Exception {
        Map<String, Object> question = new LinkedHashMap<>();
        question.put("type", "SINGLE_CHOICE");
        question.put("stem", stem);
        question.put("explanation", "hardening test explanation");
        question.put("options", List.of(option("yes", true), option("no", false)));
        MvcResult result = sendJson(teacher.session(), HttpMethod.POST, "/api/questions",
                        objectMapper.writeValueAsString(question), csrf)
                .andExpect(status().isCreated())
                .andReturn();
        Number id = JsonPath.read(result.getResponse().getContentAsString(), "$.id");
        return id.longValue();
    }

    private Map<String, Object> option(String content, boolean isCorrect) {
        Map<String, Object> option = new LinkedHashMap<>();
        option.put("content", content);
        option.put("isCorrect", isCorrect);
        return option;
    }

    private long createExam(LoginResult teacher, CsrfPair csrf, Instant now, String title) throws Exception {
        Map<String, Object> exam = new LinkedHashMap<>();
        exam.put("title", title);
        exam.put("description", "hardening concurrency description");
        exam.put("durationMinutes", 60);
        exam.put("startAt", now.minusSeconds(3600).toString());
        exam.put("endAt", now.plusSeconds(7200).toString());
        MvcResult result = sendJson(teacher.session(), HttpMethod.POST, "/api/exams",
                        objectMapper.writeValueAsString(exam), csrf)
                .andExpect(status().isCreated())
                .andReturn();
        Number id = JsonPath.read(result.getResponse().getContentAsString(), "$.id");
        return id.longValue();
    }

    private void addQuestionToExam(LoginResult teacher, CsrfPair csrf, long examId, long questionId)
            throws Exception {
        sendJson(teacher.session(), HttpMethod.POST, "/api/exams/" + examId + "/questions",
                        objectMapper.writeValueAsString(Map.of("questionId", questionId, "score", 5)), csrf)
                .andExpect(status().isCreated());
    }
}
