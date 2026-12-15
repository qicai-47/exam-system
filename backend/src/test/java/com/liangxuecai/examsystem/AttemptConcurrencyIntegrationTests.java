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
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import com.fasterxml.jackson.databind.JsonNode;
import com.jayway.jsonpath.JsonPath;
import com.liangxuecai.examsystem.attempt.AttemptAnswerOption;
import com.liangxuecai.examsystem.attempt.AttemptAnswerOptionRepository;
import com.liangxuecai.examsystem.attempt.AttemptService;
import com.liangxuecai.examsystem.attempt.AttemptStatus;
import com.liangxuecai.examsystem.attempt.ExamAttempt;
import com.liangxuecai.examsystem.attempt.ExamAttemptRepository;
import com.liangxuecai.examsystem.attempt.SubmitReason;
import com.liangxuecai.examsystem.attempt.dto.SubmitAnswerRequest;
import com.liangxuecai.examsystem.attempt.dto.SubmitAttemptRequest;
import com.liangxuecai.examsystem.attempt.dto.SubmitAttemptResponse;
import com.liangxuecai.examsystem.user.AppUser;
import com.liangxuecai.examsystem.user.UserRole;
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
 * Deliberately not @Transactional: the two submit threads must see committed
 * data and must use independent transactions to exercise the attempt row lock.
 * The unique test property gives this class its own cached context and embedded
 * PostgreSQL instance, so its committed fixtures cannot leak into other tests.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = "app.test.isolation=attempt-concurrency")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class AttemptConcurrencyIntegrationTests extends ApiTestSupport {

    @Autowired
    private AttemptService attemptService;

    @Autowired
    private ExamAttemptRepository examAttemptRepository;

    @Autowired
    private AttemptAnswerOptionRepository answerOptionRepository;

    @Test
    void concurrentSubmitsGradeOnlyOnceAndReturnTheSameResult() throws Exception {
        Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
        createUser("m6.concurrency.teacher", "TeacherPass1!", UserRole.TEACHER, true);
        LoginResult teacher = login("m6.concurrency.teacher", "TeacherPass1!");
        CsrfPair teacherCsrf = fetchCsrf();
        long questionId = createBankQuestion(teacher, teacherCsrf);
        long examId = createExam(teacher, teacherCsrf, now);
        addQuestionToExam(teacher, teacherCsrf, examId, questionId);
        send(teacher.session(), HttpMethod.POST, "/api/exams/" + examId + "/publish", teacherCsrf)
                .andExpect(status().isOk());

        AppUser studentUser = createUser(
                "m6.concurrency.student", "StudentPass1!", UserRole.STUDENT, true);
        LoginResult student = login("m6.concurrency.student", "StudentPass1!");
        CsrfPair studentCsrf = fetchCsrf();
        MvcResult startResult = send(student.session(), HttpMethod.POST,
                        "/api/exams/" + examId + "/attempts", studentCsrf)
                .andExpect(status().isCreated())
                .andReturn();
        Number attemptNumber = JsonPath.read(startResult.getResponse().getContentAsString(), "$.attemptId");
        long attemptId = attemptNumber.longValue();
        MvcResult stateResult = getAs(student.session(), "/api/attempts/" + attemptId)
                .andExpect(status().isOk())
                .andReturn();
        JsonNode state = objectMapper.readTree(stateResult.getResponse().getContentAsString());
        JsonNode question = state.get("questions").get(0);
        long examQuestionId = question.get("examQuestionId").asLong();
        long correctOptionId = question.get("options").get(0).get("id").asLong();
        long wrongOptionId = question.get("options").get(1).get("id").asLong();

        SubmitAttemptRequest correct = new SubmitAttemptRequest(List.of(
                new SubmitAnswerRequest(examQuestionId, List.of(correctOptionId))));
        SubmitAttemptRequest wrong = new SubmitAttemptRequest(List.of(
                new SubmitAnswerRequest(examQuestionId, List.of(wrongOptionId))));

        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch go = new CountDownLatch(1);
        try {
            Callable<SubmitAttemptResponse> correctTask = () -> {
                ready.countDown();
                go.await();
                return attemptService.submitAttempt(attemptId, correct, studentUser.getId());
            };
            Callable<SubmitAttemptResponse> wrongTask = () -> {
                ready.countDown();
                go.await();
                return attemptService.submitAttempt(attemptId, wrong, studentUser.getId());
            };
            Future<SubmitAttemptResponse> correctFuture = pool.submit(correctTask);
            Future<SubmitAttemptResponse> wrongFuture = pool.submit(wrongTask);
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            go.countDown();

            SubmitAttemptResponse first = correctFuture.get(15, TimeUnit.SECONDS);
            SubmitAttemptResponse second = wrongFuture.get(15, TimeUnit.SECONDS);
            assertThat(first.status()).isEqualTo(AttemptStatus.SUBMITTED);
            assertThat(second.status()).isEqualTo(AttemptStatus.SUBMITTED);
            assertThat(first.attemptId()).isEqualTo(attemptId);
            assertThat(second.attemptId()).isEqualTo(attemptId);
            assertThat(first.score()).isEqualByComparingTo(second.score());
            assertThat(first.maxScore()).isEqualByComparingTo("5.00");
            assertThat(second.maxScore()).isEqualByComparingTo("5.00");
            assertThat(first.submittedAt()).isEqualTo(second.submittedAt());
            assertThat(first.submitReason()).isEqualTo(SubmitReason.MANUAL);
            assertThat(second.submitReason()).isEqualTo(SubmitReason.MANUAL);

            boolean correctWon = first.score().compareTo(new BigDecimal("5.00")) == 0;
            assertThat(first.score()).isEqualByComparingTo(correctWon ? "5.00" : "0.00");
            List<AttemptAnswerOption> storedAnswers = answerOptionRepository.findByAttemptId(attemptId);
            assertThat(storedAnswers).hasSize(1);
            assertThat(storedAnswers.get(0).getOptionId())
                    .isEqualTo(correctWon ? correctOptionId : wrongOptionId);
            ExamAttempt storedAttempt = examAttemptRepository.findById(attemptId).orElseThrow();
            assertThat(storedAttempt.getStatus()).isEqualTo(AttemptStatus.SUBMITTED);
            assertThat(storedAttempt.getScore()).isEqualByComparingTo(first.score());
        } finally {
            pool.shutdownNow();
        }
    }

    private long createBankQuestion(LoginResult teacher, CsrfPair csrf) throws Exception {
        Map<String, Object> question = new LinkedHashMap<>();
        question.put("type", "SINGLE_CHOICE");
        question.put("stem", "M6 concurrency question");
        question.put("explanation", "M6 concurrency explanation");
        question.put("options", List.of(option("A1", true), option("B1", false)));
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

    private long createExam(LoginResult teacher, CsrfPair csrf, Instant now) throws Exception {
        Map<String, Object> exam = new LinkedHashMap<>();
        exam.put("title", "M6 concurrency exam");
        exam.put("description", "M6 concurrency description");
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
