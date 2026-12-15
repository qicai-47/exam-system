package com.liangxuecai.examsystem;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.fasterxml.jackson.databind.JsonNode;
import com.jayway.jsonpath.JsonPath;
import com.liangxuecai.examsystem.attempt.AttemptAnswerOptionRepository;
import com.liangxuecai.examsystem.attempt.ExamAttempt;
import com.liangxuecai.examsystem.attempt.ExamAttemptRepository;
import com.liangxuecai.examsystem.exam.Exam;
import com.liangxuecai.examsystem.exam.ExamRepository;
import com.liangxuecai.examsystem.exam.ExamStatus;
import com.liangxuecai.examsystem.user.AppUser;
import com.liangxuecai.examsystem.user.UserRole;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class AttemptIntegrationTests extends ApiTestSupport {

    @Autowired
    private ExamRepository examRepository;

    @Autowired
    private ExamAttemptRepository examAttemptRepository;

    @Autowired
    private AttemptAnswerOptionRepository answerOptionRepository;

    @Test
    void studentExamListShowsOnlyPublishedExamsOrderedByStartTime() throws Exception {
        Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
        LoginResult teacher = newTeacher("m5.list.teacher");
        CsrfPair teacherCsrf = fetchCsrf();
        createPublishedExam(teacher, teacherCsrf, "M5LIST Ongoing",
                now.minusSeconds(3600), now.plusSeconds(7200), 60);
        createExam(teacher, teacherCsrf,
                examMap("M5LIST Draft", now.plusSeconds(3600), now.plusSeconds(7200), 60, null));

        AppUser owner = userRepository.findByUsername("m5.list.teacher").orElseThrow();
        Exam scheduled = new Exam(owner.getId(), "M5LIST Scheduled", null, 60,
                now.plusSeconds(7200), now.plusSeconds(9000), null);
        scheduled.setStatus(ExamStatus.PUBLISHED);
        scheduled.setPublishedAt(now);
        examRepository.saveAndFlush(scheduled);

        StudentSession student = newStudent("m5.list.student");
        String listBody = getAs(student.login().session(), "/api/student/exams")
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        JsonNode root = objectMapper.readTree(listBody);
        assertThat(root.get("total").asInt()).isEqualTo(2);
        JsonNode items = root.get("items");
        assertThat(items.size()).isEqualTo(2);
        assertThat(items.get(0).get("title").asText()).isEqualTo("M5LIST Scheduled");
        assertThat(items.get(0).get("phase").asText()).isEqualTo("SCHEDULED");
        assertThat(items.get(0).get("questionCount").asInt()).isZero();
        assertThat(items.get(1).get("title").asText()).isEqualTo("M5LIST Ongoing");
        assertThat(items.get(1).get("phase").asText()).isEqualTo("ONGOING");
        assertThat(items.get(1).get("questionCount").asInt()).isEqualTo(2);
        assertThat(items.get(1).get("totalScore").asDouble()).isEqualTo(15.0);
        JsonNode myAttempt = items.get(1).get("myAttempt");
        assertThat(myAttempt == null || myAttempt.isNull()).isTrue();

        getAs(student.login().session(), "/api/student/exams?size=101")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("size"));
    }

    @Test
    void startAttemptIsIdempotentAndStateHidesCorrectnessData() throws Exception {
        Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
        LoginResult teacher = newTeacher("m5.start.teacher");
        CsrfPair teacherCsrf = fetchCsrf();
        long examId = createPublishedExam(teacher, teacherCsrf, "M5 start exam",
                now.minusSeconds(3600), now.plusSeconds(7200), 60);
        StudentSession student = newStudent("m5.start.student");
        CsrfPair studentCsrf = fetchCsrf();

        MvcResult firstStart = send(student.login().session(), HttpMethod.POST,
                        "/api/exams/" + examId + "/attempts", studentCsrf)
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode start = objectMapper.readTree(bodyOf(firstStart));
        long attemptId = start.get("attemptId").asLong();
        assertThat(start.get("status").asText()).isEqualTo("IN_PROGRESS");
        assertThat(start.get("examId").asLong()).isEqualTo(examId);
        assertThat(start.get("examTitle").asText()).isEqualTo("M5 start exam");
        Instant startedAt = Instant.parse(start.get("startedAt").asText());
        Instant deadlineAt = Instant.parse(start.get("deadlineAt").asText());
        assertThat(Duration.between(startedAt, deadlineAt).toSeconds()).isEqualTo(3600);
        assertThat(start.get("serverTime").asText()).isNotBlank();

        MvcResult secondStart = send(student.login().session(), HttpMethod.POST,
                        "/api/exams/" + examId + "/attempts", studentCsrf)
                .andExpect(status().isOk())
                .andReturn();
        JsonNode second = objectMapper.readTree(bodyOf(secondStart));
        assertThat(second.get("attemptId").asLong()).isEqualTo(attemptId);
        assertThat(Instant.parse(second.get("startedAt").asText())).isEqualTo(startedAt);
        assertThat(Instant.parse(second.get("deadlineAt").asText())).isEqualTo(deadlineAt);

        String stateBody = attemptState(student.login(), attemptId);
        JsonNode state = objectMapper.readTree(stateBody);
        assertThat(state.get("attemptId").asLong()).isEqualTo(attemptId);
        assertThat(state.get("examId").asLong()).isEqualTo(examId);
        assertThat(state.get("examTitle").asText()).isEqualTo("M5 start exam");
        assertThat(state.get("status").asText()).isEqualTo("IN_PROGRESS");
        assertThat(state.get("questions").size()).isEqualTo(2);
        assertThat(state.get("answers").size()).isZero();
        assertThat(state.get("questions").get(0).get("options").size()).isGreaterThanOrEqualTo(2);
        assertThat(stateBody).doesNotContain("\"isCorrect\"").doesNotContain("\"explanation\"");

        String listBody = getAs(student.login().session(), "/api/student/exams")
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        JsonNode myAttempt = objectMapper.readTree(listBody).get("items").get(0).get("myAttempt");
        assertThat(myAttempt.get("id").asLong()).isEqualTo(attemptId);
        assertThat(myAttempt.get("status").asText()).isEqualTo("IN_PROGRESS");
        assertThat(myAttempt.get("deadlineAt").asText()).isNotBlank();
    }

    @Test
    void startAttemptRejectsScheduledAndEndedExams() throws Exception {
        Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
        AppUser owner = createUser("m5.window.teacher", "TeacherPass1!", UserRole.TEACHER, true);
        Exam scheduled = new Exam(owner.getId(), "M5 Window Scheduled", null, 60,
                now.plusSeconds(3600), now.plusSeconds(7200), null);
        scheduled.setStatus(ExamStatus.PUBLISHED);
        scheduled.setPublishedAt(now);
        Exam savedScheduled = examRepository.saveAndFlush(scheduled);
        Exam ended = new Exam(owner.getId(), "M5 Window Ended", null, 60,
                now.minusSeconds(7200), now.minusSeconds(3600), null);
        ended.setStatus(ExamStatus.PUBLISHED);
        ended.setPublishedAt(now.minusSeconds(7200));
        Exam savedEnded = examRepository.saveAndFlush(ended);

        StudentSession student = newStudent("m5.window.student");
        CsrfPair csrf = fetchCsrf();
        send(student.login().session(), HttpMethod.POST,
                        "/api/exams/" + savedScheduled.getId() + "/attempts", csrf)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EXAM_NOT_STARTED"));
        send(student.login().session(), HttpMethod.POST,
                        "/api/exams/" + savedEnded.getId() + "/attempts", csrf)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EXAM_ENDED"));
        assertThat(examAttemptRepository.count()).isZero();
    }

    @Test
    void startDeadlineIsCappedByExamEndAt() throws Exception {
        Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
        LoginResult teacher = newTeacher("m5.deadline.teacher");
        CsrfPair teacherCsrf = fetchCsrf();
        Instant endAt = now.plusSeconds(600);
        long examId = createPublishedExam(teacher, teacherCsrf, "M5 Deadline Cap",
                now.minusSeconds(3600), endAt, 60);
        StudentSession student = newStudent("m5.deadline.student");
        CsrfPair csrf = fetchCsrf();

        MvcResult begin = send(student.login().session(), HttpMethod.POST,
                        "/api/exams/" + examId + "/attempts", csrf)
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode start = objectMapper.readTree(bodyOf(begin));
        assertThat(Instant.parse(start.get("deadlineAt").asText())).isEqualTo(endAt);
    }

    @Test
    void studentCanSaveReplaceAndClearAnswers() throws Exception {
        Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
        LoginResult teacher = newTeacher("m5.save.teacher");
        CsrfPair teacherCsrf = fetchCsrf();
        long examId = createPublishedExam(teacher, teacherCsrf, "M5 save exam",
                now.minusSeconds(3600), now.plusSeconds(7200), 60);
        StudentSession student = newStudent("m5.save.student");
        CsrfPair csrf = fetchCsrf();
        long attemptId = startAttempt(student.login(), csrf, examId);
        QuestionView single = questionByType(attemptState(student.login(), attemptId), "SINGLE_CHOICE");
        QuestionView multiple = questionByType(attemptState(student.login(), attemptId), "MULTIPLE_CHOICE");
        long firstSingle = single.optionIds().get(0);
        long secondSingle = single.optionIds().get(1);

        MvcResult savedSingle = saveAnswer(student.login(), csrf, attemptId,
                        single.examQuestionId(), List.of(secondSingle))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode saved = objectMapper.readTree(bodyOf(savedSingle));
        assertThat(ids(saved.get("selectedOptionIds"))).containsExactly(secondSingle);
        assertThat(saved.get("savedAt").asText()).isNotBlank();
        assertThat(saved.get("serverTime").asText()).isNotBlank();
        assertThat(answerIdsFor(attemptState(student.login(), attemptId), single.examQuestionId()))
                .containsExactly(secondSingle);

        saveAnswer(student.login(), csrf, attemptId, single.examQuestionId(), List.of(firstSingle))
                .andExpect(status().isOk());
        assertThat(answerIdsFor(attemptState(student.login(), attemptId), single.examQuestionId()))
                .containsExactly(firstSingle);

        saveAnswer(student.login(), csrf, attemptId, single.examQuestionId(), List.of())
                .andExpect(status().isOk());
        assertThat(answerIdsFor(attemptState(student.login(), attemptId), single.examQuestionId()))
                .isEmpty();

        long firstMultiple = multiple.optionIds().get(0);
        long secondMultiple = multiple.optionIds().get(1);
        MvcResult savedMultiple = saveAnswer(student.login(), csrf, attemptId,
                        multiple.examQuestionId(), List.of(secondMultiple, firstMultiple))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode multipleSaved = objectMapper.readTree(bodyOf(savedMultiple));
        assertThat(ids(multipleSaved.get("selectedOptionIds"))).containsExactly(firstMultiple, secondMultiple);
        assertThat(answerIdsFor(attemptState(student.login(), attemptId), multiple.examQuestionId()))
                .containsExactly(firstMultiple, secondMultiple);

        saveAnswer(student.login(), csrf, attemptId, multiple.examQuestionId(), List.of(secondMultiple))
                .andExpect(status().isOk());
        assertThat(answerIdsFor(attemptState(student.login(), attemptId), multiple.examQuestionId()))
                .containsExactly(secondMultiple);
    }

    @Test
    void saveAnswerValidatesQuestionAndOptionMembership() throws Exception {
        Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
        LoginResult teacher = newTeacher("m5.validate.teacher");
        CsrfPair teacherCsrf = fetchCsrf();
        long examId = createPublishedExam(teacher, teacherCsrf, "M5 validate exam",
                now.minusSeconds(3600), now.plusSeconds(7200), 60);
        StudentSession student = newStudent("m5.validate.student");
        CsrfPair csrf = fetchCsrf();
        long attemptId = startAttempt(student.login(), csrf, examId);
        QuestionView single = questionByType(attemptState(student.login(), attemptId), "SINGLE_CHOICE");
        QuestionView multiple = questionByType(attemptState(student.login(), attemptId), "MULTIPLE_CHOICE");
        long firstSingle = single.optionIds().get(0);
        long secondSingle = single.optionIds().get(1);

        saveAnswer(student.login(), csrf, attemptId, single.examQuestionId(), List.of(firstSingle))
                .andExpect(status().isOk());

        saveAnswer(student.login(), csrf, attemptId, single.examQuestionId(), List.of(firstSingle, secondSingle))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[*].field", hasItem("selectedOptionIds")));

        saveAnswer(student.login(), csrf, attemptId, single.examQuestionId(),
                        List.of(multiple.optionIds().get(0)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[*].field", hasItem("selectedOptionIds")));

        saveAnswer(student.login(), csrf, attemptId, single.examQuestionId(), List.of(999999L))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[*].field", hasItem("selectedOptionIds")));

        saveAnswer(student.login(), csrf, attemptId, single.examQuestionId(), List.of(firstSingle, firstSingle))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[*].field", hasItem("selectedOptionIds")));

        long otherExamId = createPublishedExam(teacher, teacherCsrf, "M5 other exam",
                now.minusSeconds(3600), now.plusSeconds(7200), 60);
        long foreignQuestionId = examDetail(teacher, otherExamId).get("questions").get(0).get("id").asLong();
        saveAnswer(student.login(), csrf, attemptId, foreignQuestionId, List.of(firstSingle))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[*].field", hasItem("examQuestionId")));

        assertThat(answerIdsFor(attemptState(student.login(), attemptId), single.examQuestionId()))
                .containsExactly(firstSingle);
    }

    @Test
    void expiredAttemptRejectsAnswerSaves() throws Exception {
        Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
        LoginResult teacher = newTeacher("m5.expired.teacher");
        CsrfPair teacherCsrf = fetchCsrf();
        long examId = createPublishedExam(teacher, teacherCsrf, "M5 expired attempt",
                now.minusSeconds(10800), now.plusSeconds(7200), 60);
        StudentSession student = newStudent("m5.expired.student");
        JsonNode firstQuestion = examDetail(teacher, examId).get("questions").get(0);
        long examQuestionId = firstQuestion.get("id").asLong();
        long optionId = firstQuestion.get("options").get(0).get("id").asLong();

        ExamAttempt expiredAttempt = new ExamAttempt(
                examId, student.user().getId(), now.minusSeconds(7200), now.minusSeconds(3600));
        expiredAttempt = examAttemptRepository.saveAndFlush(expiredAttempt);
        CsrfPair csrf = fetchCsrf();

        saveAnswer(student.login(), csrf, expiredAttempt.getId(), examQuestionId, List.of(optionId))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EXAM_TIME_UP"));
        assertThat(answerOptionRepository.findByAttemptId(expiredAttempt.getId())).isEmpty();
    }

    @Test
    void attemptOwnershipAndRoleRulesAreEnforced() throws Exception {
        Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
        LoginResult teacher = newTeacher("m5.owner.teacher");
        CsrfPair teacherCsrf = fetchCsrf();
        long examId = createPublishedExam(teacher, teacherCsrf, "M5 ownership exam",
                now.minusSeconds(3600), now.plusSeconds(7200), 60);
        StudentSession studentA = newStudent("m5.owner.student.a");
        StudentSession studentB = newStudent("m5.owner.student.b");
        CsrfPair csrfA = fetchCsrf();
        CsrfPair csrfB = fetchCsrf();
        LoginResult admin = loginAsSeededAdmin();
        CsrfPair adminCsrf = fetchCsrf();

        long attemptId = startAttempt(studentA.login(), csrfA, examId);
        QuestionView single = questionByType(attemptState(studentA.login(), attemptId), "SINGLE_CHOICE");
        long optionId = single.optionIds().get(0);

        getAs(studentA.login().session(), "/api/attempts/" + attemptId)
                .andExpect(status().isOk());
        getAs(studentB.login().session(), "/api/attempts/" + attemptId)
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
        saveAnswer(studentB.login(), csrfB, attemptId, single.examQuestionId(), List.of(optionId))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));

        getAs(teacher.session(), "/api/student/exams")
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        getAs(admin.session(), "/api/student/exams")
                .andExpect(status().isForbidden());
        getAs(teacher.session(), "/api/attempts/" + attemptId)
                .andExpect(status().isForbidden());
        getAs(admin.session(), "/api/attempts/" + attemptId)
                .andExpect(status().isForbidden());
        send(teacher.session(), HttpMethod.POST, "/api/exams/" + examId + "/attempts", teacherCsrf)
                .andExpect(status().isForbidden());
        send(admin.session(), HttpMethod.POST, "/api/exams/" + examId + "/attempts", adminCsrf)
                .andExpect(status().isForbidden());
        getAs(studentA.login().session(), "/api/exams")
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/student/exams"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
        mockMvc.perform(get("/api/attempts/" + attemptId))
                .andExpect(status().isUnauthorized());

        String listB = getAs(studentB.login().session(), "/api/student/exams")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andReturn().getResponse().getContentAsString();
        JsonNode attemptB = objectMapper.readTree(listB).get("items").get(0).get("myAttempt");
        assertThat(attemptB == null || attemptB.isNull()).isTrue();
    }

    private LoginResult newTeacher(String username) throws Exception {
        createUser(username, username, "TeacherPass1!", UserRole.TEACHER, true);
        return login(username, "TeacherPass1!");
    }

    private StudentSession newStudent(String username) throws Exception {
        AppUser user = createUser(username, username, "StudentPass1!", UserRole.STUDENT, true);
        return new StudentSession(login(username, "StudentPass1!"), user);
    }

    private long createPublishedExam(LoginResult teacher, CsrfPair csrf, String title,
                                     Instant startAt, Instant endAt, int durationMinutes) throws Exception {
        long singleId = createBankQuestion(teacher, csrf, "SINGLE_CHOICE", "M5QB single " + title);
        long multipleId = createBankQuestion(teacher, csrf, "MULTIPLE_CHOICE", "M5QB multiple " + title);
        long examId = createExam(teacher, csrf,
                examMap(title, startAt, endAt, durationMinutes, null));
        addQuestionToExam(teacher, csrf, examId, singleId, 5);
        addQuestionToExam(teacher, csrf, examId, multipleId, 10);
        send(teacher.session(), HttpMethod.POST, "/api/exams/" + examId + "/publish", csrf)
                .andExpect(status().isOk());
        return examId;
    }

    private long createBankQuestion(LoginResult teacher, CsrfPair csrf, String type, String stem) throws Exception {
        MvcResult result = sendJson(teacher.session(), HttpMethod.POST, "/api/questions",
                        objectMapper.writeValueAsString(questionBody(type, stem)), csrf)
                .andExpect(status().isCreated())
                .andReturn();
        Number id = JsonPath.read(result.getResponse().getContentAsString(), "$.id");
        return id.longValue();
    }

    private Map<String, Object> questionBody(String type, String stem) {
        List<Map<String, Object>> options = new ArrayList<>();
        if ("MULTIPLE_CHOICE".equals(type)) {
            options.add(option("A1", true));
            options.add(option("B1", true));
        } else {
            options.add(option("A1", true));
            options.add(option("B1", false));
        }
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("type", type);
        body.put("stem", stem);
        body.put("explanation", "M5 bank explanation");
        body.put("options", options);
        return body;
    }

    private Map<String, Object> option(String content, boolean isCorrect) {
        Map<String, Object> option = new LinkedHashMap<>();
        option.put("content", content);
        option.put("isCorrect", isCorrect);
        return option;
    }

    private Map<String, Object> examMap(String title, Instant startAt, Instant endAt,
                                        int durationMinutes, Integer passScore) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("title", title);
        body.put("description", "M5 exam description");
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

    private void addQuestionToExam(LoginResult teacher, CsrfPair csrf, long examId,
                                   long questionId, int score) throws Exception {
        sendJson(teacher.session(), HttpMethod.POST, "/api/exams/" + examId + "/questions",
                        objectMapper.writeValueAsString(Map.of("questionId", questionId, "score", score)), csrf)
                .andExpect(status().isCreated());
    }

    private long startAttempt(LoginResult student, CsrfPair csrf, long examId) throws Exception {
        MvcResult result = send(student.session(), HttpMethod.POST,
                        "/api/exams/" + examId + "/attempts", csrf)
                .andExpect(status().isCreated())
                .andReturn();
        Number id = JsonPath.read(result.getResponse().getContentAsString(), "$.attemptId");
        return id.longValue();
    }

    private String attemptState(LoginResult student, long attemptId) throws Exception {
        return getAs(student.session(), "/api/attempts/" + attemptId)
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
    }

    private JsonNode examDetail(LoginResult teacher, long examId) throws Exception {
        return objectMapper.readTree(getAs(teacher.session(), "/api/exams/" + examId)
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
    }

    private ResultActions saveAnswer(LoginResult student, CsrfPair csrf, long attemptId,
                                     long examQuestionId, List<Long> selectedOptionIds) throws Exception {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("selectedOptionIds", selectedOptionIds);
        return sendJson(student.session(), HttpMethod.PUT,
                "/api/attempts/" + attemptId + "/answers/" + examQuestionId,
                objectMapper.writeValueAsString(body), csrf);
    }

    private QuestionView questionByType(String stateBody, String type) throws Exception {
        JsonNode state = objectMapper.readTree(stateBody);
        for (JsonNode question : state.get("questions")) {
            if (type.equals(question.get("type").asText())) {
                List<Long> optionIds = new ArrayList<>();
                for (JsonNode option : question.get("options")) {
                    optionIds.add(option.get("id").asLong());
                }
                return new QuestionView(question.get("examQuestionId").asLong(), optionIds);
            }
        }
        throw new AssertionError("No question of type " + type + " in state");
    }

    private List<Long> answerIdsFor(String stateBody, long examQuestionId) throws Exception {
        JsonNode answers = objectMapper.readTree(stateBody).get("answers");
        for (JsonNode answer : answers) {
            if (answer.get("examQuestionId").asLong() == examQuestionId) {
                return ids(answer.get("selectedOptionIds"));
            }
        }
        return List.of();
    }

    private List<Long> ids(JsonNode array) {
        List<Long> values = new ArrayList<>();
        for (JsonNode value : array) {
            values.add(value.asLong());
        }
        return values;
    }

    private String bodyOf(MvcResult result) throws Exception {
        return result.getResponse().getContentAsString();
    }

    private long idOf(MvcResult result) throws Exception {
        Number id = JsonPath.read(result.getResponse().getContentAsString(), "$.id");
        return id.longValue();
    }

    private record StudentSession(LoginResult login, AppUser user) {
    }

    private record QuestionView(long examQuestionId, List<Long> optionIds) {
    }
}
