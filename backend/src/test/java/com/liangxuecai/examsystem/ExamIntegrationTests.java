package com.liangxuecai.examsystem;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.jayway.jsonpath.JsonPath;
import com.liangxuecai.examsystem.exam.Exam;
import com.liangxuecai.examsystem.exam.ExamRepository;
import com.liangxuecai.examsystem.exam.ExamStatus;
import com.liangxuecai.examsystem.user.AppUser;
import com.liangxuecai.examsystem.user.UserRole;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class ExamIntegrationTests extends ApiTestSupport {

    @Autowired
    private ExamRepository examRepository;

    @Autowired
    private EntityManager entityManager;

    @Test
    void teacherCanManageDraftExamMetadataAndList() throws Exception {
        LoginResult teacher = newTeacher("exam.manager");
        CsrfPair csrf = fetchCsrf();
        Instant now = Instant.now();

        long examId = createExam(teacher, csrf,
                examMap("M4EXAM Alpha", now.plusSeconds(3600), now.plusSeconds(7200), 60, 50));

        String detail = detailJson(teacher, examId);
        assertThat(((Number) JsonPath.read(detail, "$.totalScore")).doubleValue()).isZero();

        getAs(teacher.session(), "/api/exams/" + examId)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("M4EXAM Alpha"))
                .andExpect(jsonPath("$.status").value("DRAFT"))
                .andExpect(jsonPath("$.phase").value("DRAFT"))
                .andExpect(jsonPath("$.questionCount").value(0))
                .andExpect(jsonPath("$.questions.length()").value(0));

        Map<String, Object> update = examMap("M4EXAM Beta", now.plusSeconds(3600),
                now.plusSeconds(10800), 90, 60);
        sendJson(teacher.session(), HttpMethod.PUT, "/api/exams/" + examId,
                        objectMapper.writeValueAsString(update), csrf)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("M4EXAM Beta"))
                .andExpect(jsonPath("$.durationMinutes").value(90))
                .andExpect(jsonPath("$.passScore").value(60));

        getAs(teacher.session(), "/api/exams?keyword=m4exam&status=DRAFT")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].title").value("M4EXAM Beta"));

        getAs(teacher.session(), "/api/exams?keyword=m4exam&status=PUBLISHED")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(0));

        send(teacher.session(), HttpMethod.DELETE, "/api/exams/" + examId, csrf)
                .andExpect(status().isNoContent());

        getAs(teacher.session(), "/api/exams/" + examId)
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    void metadataValidationRejectsInvalidExamInput() throws Exception {
        LoginResult teacher = newTeacher("exam.validator");
        CsrfPair csrf = fetchCsrf();
        Instant now = Instant.now();

        Map<String, Object> base = examMap("Valid title", now.plusSeconds(3600),
                now.plusSeconds(7200), 60, 50);

        Map<String, Object> blankTitle = new LinkedHashMap<>(base);
        blankTitle.put("title", "   ");
        expectExamInvalid(teacher, csrf, blankTitle, "title");

        Map<String, Object> zeroDuration = new LinkedHashMap<>(base);
        zeroDuration.put("durationMinutes", 0);
        expectExamInvalid(teacher, csrf, zeroDuration, "durationMinutes");

        Map<String, Object> reversedWindow = new LinkedHashMap<>(base);
        reversedWindow.put("startAt", now.plusSeconds(7200).toString());
        reversedWindow.put("endAt", now.plusSeconds(3600).toString());
        expectExamInvalid(teacher, csrf, reversedWindow, "endAt");

        Map<String, Object> negativePassScore = new LinkedHashMap<>(base);
        negativePassScore.put("passScore", -1);
        expectExamInvalid(teacher, csrf, negativePassScore, "passScore");
    }

    @Test
    void paperCompositionCopiesSnapshotsAndSurvivesQuestionBankEdits() throws Exception {
        LoginResult teacher = newTeacher("exam.composer");
        CsrfPair csrf = fetchCsrf();
        long singleQuestionId = createBankQuestion(teacher, csrf, "SINGLE_CHOICE",
                "M4QB original single");
        long multipleQuestionId = createBankQuestion(teacher, csrf, "MULTIPLE_CHOICE",
                "M4QB multiple");
        long examId = createExam(teacher, csrf,
                examMap("M4 paper", Instant.now().plusSeconds(3600),
                        Instant.now().plusSeconds(7200), 60, null));

        addQuestionToExam(teacher, csrf, examId, singleQuestionId, 5);
        addQuestionToExam(teacher, csrf, examId, multipleQuestionId, 10);

        String detail = detailJson(teacher, examId);
        assertThat(((Number) JsonPath.read(detail, "$.totalScore")).doubleValue()).isEqualTo(15.0);
        Number firstSource = JsonPath.read(detail, "$.questions[0].sourceQuestionId");
        assertThat(firstSource.longValue()).isEqualTo(singleQuestionId);
        assertThat(((Number) JsonPath.read(detail, "$.questions[0].score")).doubleValue()).isEqualTo(5.0);
        assertThat(((List<?>) JsonPath.read(detail, "$.questions[0].options")).size()).isEqualTo(2);
        assertThat((String) JsonPath.read(detail, "$.questions[0].stem")).isEqualTo("M4QB original single");
        getAs(teacher.session(), "/api/exams/" + examId)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.questions[0].options[0].isCorrect").value(true))
                .andExpect(jsonPath("$.questions[0].explanation").value("M4 bank explanation"));

        String listBody = getAs(teacher.session(), "/api/exams?keyword=paper")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].questionCount").value(2))
                .andReturn().getResponse().getContentAsString();
        assertThat(((Number) JsonPath.read(listBody, "$.items[0].totalScore")).doubleValue())
                .isEqualTo(15.0);

        Map<String, Object> changedBankQuestion = questionBody("SINGLE_CHOICE", "M4QB changed after adding");
        sendJson(teacher.session(), HttpMethod.PUT, "/api/questions/" + singleQuestionId,
                        objectMapper.writeValueAsString(changedBankQuestion), csrf)
                .andExpect(status().isOk());

        getAs(teacher.session(), "/api/exams/" + examId)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.questions[0].stem").value("M4QB original single"))
                .andExpect(jsonPath("$.questions[0].sourceQuestionId").value((int) singleQuestionId));

        addQuestionToExamExpecting(teacher, csrf, examId, multipleQuestionId, 3, status().isConflict())
                .andExpect(jsonPath("$.code").value("DUPLICATE_QUESTION"));

        LoginResult otherTeacher = newTeacher("exam.other.teacher");
        CsrfPair otherCsrf = fetchCsrf();
        long foreignQuestionId = createBankQuestion(otherTeacher, otherCsrf, "SINGLE_CHOICE",
                "M4QB foreign");
        addQuestionToExamExpecting(teacher, csrf, examId, foreignQuestionId, 3, status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));

        getAs(teacher.session(), "/api/exams/" + examId)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.questionCount").value(2));
    }

    @Test
    void teacherCanChangeScoreReorderAndRemovePaperQuestions() throws Exception {
        LoginResult teacher = newTeacher("exam.paper.editor");
        CsrfPair csrf = fetchCsrf();
        long firstBankId = createBankQuestion(teacher, csrf, "SINGLE_CHOICE", "M4QB first");
        long secondBankId = createBankQuestion(teacher, csrf, "SINGLE_CHOICE", "M4QB second");
        long examId = createExam(teacher, csrf,
                examMap("M4 editable paper", Instant.now().plusSeconds(3600),
                        Instant.now().plusSeconds(7200), 60, null));

        long firstPaperId = addQuestionToExam(teacher, csrf, examId, firstBankId, 5);
        long secondPaperId = addQuestionToExam(teacher, csrf, examId, secondBankId, 10);
        String before = detailJson(teacher, examId);
        assertThat(((Number) JsonPath.read(before, "$.totalScore")).doubleValue()).isEqualTo(15.0);

        sendJson(teacher.session(), HttpMethod.PUT,
                        "/api/exams/" + examId + "/questions/" + firstPaperId,
                        "{\"score\":7.5}", csrf)
                .andExpect(status().isOk());
        String afterScore = detailJson(teacher, examId);
        assertThat(((Number) JsonPath.read(afterScore, "$.totalScore")).doubleValue()).isEqualTo(17.5);

        sendJson(teacher.session(), HttpMethod.PUT, "/api/exams/" + examId + "/questions/order",
                        objectMapper.writeValueAsString(Map.of("examQuestionIds", List.of(secondPaperId, firstPaperId))),
                        csrf)
                .andExpect(status().isNoContent());

        getAs(teacher.session(), "/api/exams/" + examId)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.questions[0].id").value((int) secondPaperId))
                .andExpect(jsonPath("$.questions[1].id").value((int) firstPaperId));

        sendJson(teacher.session(), HttpMethod.PUT, "/api/exams/" + examId + "/questions/order",
                        objectMapper.writeValueAsString(Map.of("examQuestionIds", List.of(firstPaperId))),
                        csrf)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[*].field", hasItem("examQuestionIds")));
        sendJson(teacher.session(), HttpMethod.PUT, "/api/exams/" + examId + "/questions/order",
                        objectMapper.writeValueAsString(Map.of("examQuestionIds", List.of(firstPaperId, firstPaperId))),
                        csrf)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[*].field", hasItem("examQuestionIds")));

        sendJson(teacher.session(), HttpMethod.PUT,
                        "/api/exams/" + examId + "/questions/" + firstPaperId,
                        "{\"score\":0}", csrf)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[*].field", hasItem("score")));

        send(teacher.session(), HttpMethod.DELETE,
                        "/api/exams/" + examId + "/questions/" + secondPaperId, csrf)
                .andExpect(status().isNoContent());
        getAs(teacher.session(), "/api/exams/" + examId)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.questionCount").value(1));
    }

    @Test
    void publishValidatesAndFreezesExam() throws Exception {
        LoginResult teacher = newTeacher("exam.publisher");
        CsrfPair csrf = fetchCsrf();
        Instant now = Instant.now();
        long bankQuestionId = createBankQuestion(teacher, csrf, "SINGLE_CHOICE", "M4QB publish");

        long emptyExamId = createExam(teacher, csrf,
                examMap("Empty exam", now.plusSeconds(3600), now.plusSeconds(7200), 60, null));
        send(teacher.session(), HttpMethod.POST, "/api/exams/" + emptyExamId + "/publish", csrf)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EXAM_EMPTY"));

        long badPassExamId = createExam(teacher, csrf,
                examMap("Bad pass score", now.plusSeconds(3600), now.plusSeconds(7200), 60, 10));
        addQuestionToExam(teacher, csrf, badPassExamId, bankQuestionId, 5);
        send(teacher.session(), HttpMethod.POST, "/api/exams/" + badPassExamId + "/publish", csrf)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[*].field", hasItem("passScore")));

        long expiredExamId = createExam(teacher, csrf,
                examMap("Expired window", now.minusSeconds(7200), now.minusSeconds(3600), 60, null));
        addQuestionToExam(teacher, csrf, expiredExamId, bankQuestionId, 5);
        send(teacher.session(), HttpMethod.POST, "/api/exams/" + expiredExamId + "/publish", csrf)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[*].field", hasItem("endAt")));

        long examId = createExam(teacher, csrf,
                examMap("M4 publishable", now.minusSeconds(3600), now.plusSeconds(7200), 60, 5));
        long paperQuestionId = addQuestionToExam(teacher, csrf, examId, bankQuestionId, 10);

        send(teacher.session(), HttpMethod.POST, "/api/exams/" + examId + "/publish", csrf)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PUBLISHED"))
                .andExpect(jsonPath("$.phase").value("ONGOING"))
                .andExpect(jsonPath("$.publishedAt").exists());

        Map<String, Object> validMetadata = examMap("M4 publishable", now.plusSeconds(3600),
                now.plusSeconds(7200), 60, 5);
        sendJson(teacher.session(), HttpMethod.PUT, "/api/exams/" + examId,
                        objectMapper.writeValueAsString(validMetadata), csrf)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EXAM_NOT_DRAFT"));

        sendJson(teacher.session(), HttpMethod.POST, "/api/exams/" + examId + "/questions",
                        objectMapper.writeValueAsString(Map.of("questionId", bankQuestionId, "score", 3)), csrf)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EXAM_NOT_DRAFT"));

        sendJson(teacher.session(), HttpMethod.PUT,
                        "/api/exams/" + examId + "/questions/" + paperQuestionId,
                        "{\"score\":3}", csrf)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EXAM_NOT_DRAFT"));

        sendJson(teacher.session(), HttpMethod.PUT, "/api/exams/" + examId + "/questions/order",
                        objectMapper.writeValueAsString(Map.of("examQuestionIds", List.of(paperQuestionId))), csrf)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EXAM_NOT_DRAFT"));

        send(teacher.session(), HttpMethod.DELETE,
                        "/api/exams/" + examId + "/questions/" + paperQuestionId, csrf)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EXAM_NOT_DRAFT"));

        send(teacher.session(), HttpMethod.DELETE, "/api/exams/" + examId, csrf)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EXAM_NOT_DRAFT"));

        send(teacher.session(), HttpMethod.POST, "/api/exams/" + examId + "/publish", csrf)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EXAM_ALREADY_PUBLISHED"));

        sendJson(teacher.session(), HttpMethod.PUT, "/api/questions/" + bankQuestionId,
                        objectMapper.writeValueAsString(questionBody("SINGLE_CHOICE",
                                "M4QB publish changed after publish")), csrf)
                .andExpect(status().isOk());

        getAs(teacher.session(), "/api/exams/" + examId)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PUBLISHED"))
                .andExpect(jsonPath("$.questionCount").value(1))
                .andExpect(jsonPath("$.questions[0].stem").value("M4QB publish"));
    }

    @Test
    void deletingBankQuestionKeepsPaperSnapshotAndClearsSource() throws Exception {
        LoginResult teacher = newTeacher("exam.source.deleted");
        CsrfPair csrf = fetchCsrf();
        long bankQuestionId = createBankQuestion(teacher, csrf, "SINGLE_CHOICE",
                "M4QB source to delete");
        long examId = createExam(teacher, csrf,
                examMap("M4 source snapshot", Instant.now().plusSeconds(3600),
                        Instant.now().plusSeconds(7200), 60, null));
        long paperQuestionId = addQuestionToExam(teacher, csrf, examId, bankQuestionId, 5);

        send(teacher.session(), HttpMethod.DELETE, "/api/questions/" + bankQuestionId, csrf)
                .andExpect(status().isNoContent());
        entityManager.flush();
        Object sourceId = entityManager.createNativeQuery(
                        "select source_question_id from exam_question where id = :id")
                .setParameter("id", paperQuestionId)
                .getSingleResult();
        assertThat(sourceId).isNull();
        entityManager.clear();

        getAs(teacher.session(), "/api/exams/" + examId)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.questionCount").value(1))
                .andExpect(jsonPath("$.questions[0].id").value((int) paperQuestionId))
                .andExpect(jsonPath("$.questions[0].stem").value("M4QB source to delete"))
                .andExpect(jsonPath("$.questions[0].options.length()").value(2));
    }

    @Test
    void examOwnershipAndRoleRulesAreEnforced() throws Exception {
        LoginResult owner = newTeacher("exam.owner");
        LoginResult otherTeacher = newTeacher("exam.intruder");
        createUser("exam.student", "StudentPass1!", UserRole.STUDENT, true);
        LoginResult student = login("exam.student", "StudentPass1!");
        LoginResult admin = loginAsSeededAdmin();
        CsrfPair ownerCsrf = fetchCsrf();
        CsrfPair otherCsrf = fetchCsrf();

        long examId = createExam(owner, ownerCsrf,
                examMap("M4EXAM ownership", Instant.now().plusSeconds(3600),
                        Instant.now().plusSeconds(7200), 60, null));
        long questionId = createBankQuestion(owner, ownerCsrf, "SINGLE_CHOICE", "M4QB owner");

        getAs(otherTeacher.session(), "/api/exams?keyword=ownership")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(0));
        getAs(otherTeacher.session(), "/api/exams/" + examId)
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));

        Map<String, Object> validExam = examMap("M4EXAM ownership", Instant.now().plusSeconds(3600),
                Instant.now().plusSeconds(7200), 60, null);
        sendJson(otherTeacher.session(), HttpMethod.PUT, "/api/exams/" + examId,
                        objectMapper.writeValueAsString(validExam), otherCsrf)
                .andExpect(status().isNotFound());
        send(otherTeacher.session(), HttpMethod.DELETE, "/api/exams/" + examId, otherCsrf)
                .andExpect(status().isNotFound());
        sendJson(otherTeacher.session(), HttpMethod.POST, "/api/exams/" + examId + "/questions",
                        objectMapper.writeValueAsString(Map.of("questionId", questionId, "score", 5)), otherCsrf)
                .andExpect(status().isNotFound());
        send(otherTeacher.session(), HttpMethod.POST, "/api/exams/" + examId + "/publish", otherCsrf)
                .andExpect(status().isNotFound());

        getAs(owner.session(), "/api/exams?keyword=ownership")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1));

        getAs(student.session(), "/api/exams")
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        getAs(admin.session(), "/api/exams")
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        mockMvc.perform(get("/api/exams"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
    }

    @Test
    void examListSupportsFiltersPagingAndDerivedPhase() throws Exception {
        LoginResult teacher = newTeacher("exam.lister");
        CsrfPair csrf = fetchCsrf();
        Instant now = Instant.now();
        createExam(teacher, csrf,
                examMap("M4LIST One", now.plusSeconds(3600), now.plusSeconds(7200), 60, null));
        createExam(teacher, csrf,
                examMap("M4LIST Two", now.plusSeconds(3600), now.plusSeconds(7200), 60, null));

        AppUser teacherUser = userRepository.findByUsername("exam.lister").orElseThrow();
        Exam ended = new Exam(teacherUser.getId(), "M4LIST Ended", null, 60,
                now.minusSeconds(10800), now.minusSeconds(7200), null);
        ended.setStatus(ExamStatus.PUBLISHED);
        ended.setPublishedAt(now.minusSeconds(10800));
        examRepository.saveAndFlush(ended);

        getAs(teacher.session(), "/api/exams?keyword=m4list")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(3));

        getAs(teacher.session(), "/api/exams?keyword=m4list&status=DRAFT")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(2));

        getAs(teacher.session(), "/api/exams?keyword=m4list&status=PUBLISHED")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].phase").value("ENDED"));

        getAs(teacher.session(), "/api/exams?keyword=m4list&size=2&page=0")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(3))
                .andExpect(jsonPath("$.items.length()").value(2));
        getAs(teacher.session(), "/api/exams?keyword=m4list&size=2&page=1")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(1));

        getAs(teacher.session(), "/api/exams?keyword=m4list&size=101")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("size"));
        getAs(teacher.session(), "/api/exams?keyword=m4list&page=-1")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("page"));
        getAs(teacher.session(), "/api/exams?status=ESSAY")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void teacherCanWithdrawPublishedExamAndRepublishIt() throws Exception {
        Instant now = Instant.now();
        LoginResult teacher = newTeacher("exam.withdraw");
        LoginResult otherTeacher = newTeacher("exam.withdraw.other");
        CsrfPair csrf = fetchCsrf();
        CsrfPair otherCsrf = fetchCsrf();
        long bankQuestionId = createBankQuestion(teacher, csrf, "SINGLE_CHOICE", "M4QB withdraw");
        long examId = createExam(teacher, csrf,
                examMap("M4 withdrawable", now.minusSeconds(3600), now.plusSeconds(7200), 60, null));
        addQuestionToExam(teacher, csrf, examId, bankQuestionId, 5);
        send(teacher.session(), HttpMethod.POST, "/api/exams/" + examId + "/publish", csrf)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PUBLISHED"));

        createUser("exam.withdraw.student", "StudentPass1!", UserRole.STUDENT, true);
        LoginResult student = login("exam.withdraw.student", "StudentPass1!");
        CsrfPair studentCsrf = fetchCsrf();
        getAs(student.session(), "/api/student/exams")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1));

        send(otherTeacher.session(), HttpMethod.POST,
                        "/api/exams/" + examId + "/withdraw", otherCsrf)
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));

        send(teacher.session(), HttpMethod.POST, "/api/exams/" + examId + "/withdraw", csrf)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("WITHDRAWN"))
                .andExpect(jsonPath("$.phase").value("WITHDRAWN"))
                .andExpect(jsonPath("$.publishedAt").exists());

        getAs(student.session(), "/api/student/exams")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(0));
        send(student.session(), HttpMethod.POST,
                        "/api/exams/" + examId + "/attempts", studentCsrf)
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));

        getAs(teacher.session(), "/api/exams/" + examId + "/stats")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.attemptCount").value(0));
        Map<String, Object> validMetadata = examMap("M4 withdrawable", now.plusSeconds(3600),
                now.plusSeconds(7200), 60, null);
        sendJson(teacher.session(), HttpMethod.PUT, "/api/exams/" + examId,
                        objectMapper.writeValueAsString(validMetadata), csrf)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EXAM_NOT_DRAFT"));
        send(teacher.session(), HttpMethod.POST, "/api/exams/" + examId + "/withdraw", csrf)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EXAM_NOT_PUBLISHED"));

        send(teacher.session(), HttpMethod.POST, "/api/exams/" + examId + "/publish", csrf)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PUBLISHED"))
                .andExpect(jsonPath("$.phase").value("ONGOING"));
        getAs(student.session(), "/api/student/exams")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1));

        long draftExamId = createExam(teacher, csrf,
                examMap("M4 not published", now.plusSeconds(3600), now.plusSeconds(7200), 60, null));
        send(teacher.session(), HttpMethod.POST,
                        "/api/exams/" + draftExamId + "/withdraw", csrf)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EXAM_NOT_PUBLISHED"));
    }

    @Test
    void republishRestoresWithdrawnExamAfterItsWindowEnded() throws Exception {
        Instant now = Instant.now();
        LoginResult teacher = newTeacher("exam.republish.ended");
        CsrfPair csrf = fetchCsrf();
        long bankQuestionId = createBankQuestion(teacher, csrf, "SINGLE_CHOICE", "M4QB republish ended");
        long examId = createExam(teacher, csrf,
                examMap("M4 republish ended", now.minusSeconds(3600), now.plusSeconds(7200), 60, null));
        addQuestionToExam(teacher, csrf, examId, bankQuestionId, 5);
        send(teacher.session(), HttpMethod.POST, "/api/exams/" + examId + "/publish", csrf)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PUBLISHED"));

        send(teacher.session(), HttpMethod.POST, "/api/exams/" + examId + "/withdraw", csrf)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("WITHDRAWN"));

        // Move the exam window into the past: republishing must still succeed because the paper
        // and the window were frozen on first publish.
        Exam ended = examRepository.findById(examId).orElseThrow();
        ended.setEndAt(now.minusSeconds(60));
        examRepository.saveAndFlush(ended);
        entityManager.clear();
        // Read the stored timestamp back from the database so nanosecond truncation cannot skew
        // the comparison below.
        String publishedAt = JsonPath.read(detailJson(teacher, examId), "$.publishedAt");

        send(teacher.session(), HttpMethod.POST, "/api/exams/" + examId + "/publish", csrf)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PUBLISHED"))
                .andExpect(jsonPath("$.phase").value("ENDED"))
                .andExpect(jsonPath("$.questionCount").value(1))
                .andExpect(jsonPath("$.publishedAt").value(publishedAt));
    }

    private LoginResult newTeacher(String username) throws Exception {
        createUser(username, username, "TeacherPass1!", UserRole.TEACHER, true);
        return login(username, "TeacherPass1!");
    }

    private Map<String, Object> examMap(String title, Instant startAt, Instant endAt,
                                        Integer durationMinutes, Integer passScore) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("title", title);
        body.put("description", "M4 exam description");
        body.put("durationMinutes", durationMinutes);
        body.put("startAt", startAt.toString());
        body.put("endAt", endAt.toString());
        if (passScore != null) {
            body.put("passScore", passScore);
        }
        return body;
    }

    private long createExam(LoginResult teacher, CsrfPair csrf, Map<String, Object> body) throws Exception {
        MvcResult result = sendJson(teacher.session(), HttpMethod.POST, "/api/exams",
                        objectMapper.writeValueAsString(body), csrf)
                .andExpect(status().isCreated())
                .andReturn();
        return idOf(result);
    }

    private void expectExamInvalid(LoginResult teacher, CsrfPair csrf, Map<String, Object> body,
                                   String expectedField) throws Exception {
        sendJson(teacher.session(), HttpMethod.POST, "/api/exams",
                        objectMapper.writeValueAsString(body), csrf)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[*].field", hasItem(expectedField)));
    }

    private String detailJson(LoginResult teacher, long examId) throws Exception {
        return getAs(teacher.session(), "/api/exams/" + examId)
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
    }

    private String questionMap(String type, String stem) throws Exception {
        return objectMapper.writeValueAsString(questionBody(type, stem));
    }

    private Map<String, Object> questionBody(String type, String stem) {
        List<Map<String, Object>> options = new ArrayList<>();
        if ("TRUE_FALSE".equals(type)) {
            options.add(option("正确", true));
            options.add(option("错误", false));
        } else if ("MULTIPLE_CHOICE".equals(type)) {
            options.add(option("A1", true));
            options.add(option("B1", true));
        } else {
            options.add(option("A1", true));
            options.add(option("B1", false));
        }
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("type", type);
        body.put("stem", stem);
        body.put("explanation", "M4 bank explanation");
        body.put("options", options);
        return body;
    }

    private Map<String, Object> option(String content, boolean isCorrect) {
        Map<String, Object> option = new LinkedHashMap<>();
        option.put("content", content);
        option.put("isCorrect", isCorrect);
        return option;
    }

    private long createBankQuestion(LoginResult teacher, CsrfPair csrf, String type, String stem) throws Exception {
        MvcResult result = sendJson(teacher.session(), HttpMethod.POST, "/api/questions",
                        questionMap(type, stem), csrf)
                .andExpect(status().isCreated())
                .andReturn();
        return idOf(result);
    }

    private long addQuestionToExam(LoginResult teacher, CsrfPair csrf, long examId,
                                   long questionId, double score) throws Exception {
        MvcResult result = addQuestionToExamExpecting(teacher, csrf, examId, questionId, score, status().isCreated())
                .andReturn();
        return idOf(result);
    }

    private org.springframework.test.web.servlet.ResultActions addQuestionToExamExpecting(
            LoginResult teacher, CsrfPair csrf, long examId, long questionId, double score,
            org.springframework.test.web.servlet.ResultMatcher expectedStatus) throws Exception {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("questionId", questionId);
        body.put("score", score);
        return sendJson(teacher.session(), HttpMethod.POST, "/api/exams/" + examId + "/questions",
                        objectMapper.writeValueAsString(body), csrf)
                .andExpect(expectedStatus);
    }

    private long idOf(MvcResult result) throws Exception {
        Number id = JsonPath.read(result.getResponse().getContentAsString(), "$.id");
        return id.longValue();
    }
}
