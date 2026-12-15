package com.liangxuecai.examsystem;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.jayway.jsonpath.JsonPath;
import com.liangxuecai.examsystem.user.UserRole;
import org.junit.jupiter.api.Test;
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
class QuestionIntegrationTests extends ApiTestSupport {

    @Test
    void teacherCanCreateAllQuestionTypesAndReadThemBack() throws Exception {
        LoginResult teacher = newTeacher("question.creator");
        CsrfPair csrf = fetchCsrf();

        Map<String, Object> single = baseRequest("SINGLE_CHOICE", "M3QB 单选题", List.of(
                option("选项 A", true),
                option("选项 B", false),
                option("选项 C", false)));
        MvcResult singleResult = sendJson(teacher.session(), HttpMethod.POST, "/api/questions",
                        objectMapper.writeValueAsString(single), csrf)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.type").value("SINGLE_CHOICE"))
                .andExpect(jsonPath("$.stem").value("M3QB 单选题"))
                .andExpect(jsonPath("$.explanation").value("解析"))
                .andExpect(jsonPath("$.options.length()").value(3))
                .andExpect(jsonPath("$.options[0].optionKey").value("A"))
                .andExpect(jsonPath("$.options[0].order").value(1))
                .andExpect(jsonPath("$.options[0].isCorrect").value(true))
                .andExpect(jsonPath("$.options[2].optionKey").value("C"))
                .andExpect(jsonPath("$.options[2].isCorrect").value(false))
                .andReturn();
        long singleId = idOf(singleResult);

        Map<String, Object> multiple = baseRequest("MULTIPLE_CHOICE", "M3QB 多选题", List.of(
                option("选项 A", true),
                option("选项 B", false),
                option("选项 C", true),
                option("选项 D", false)));
        sendJson(teacher.session(), HttpMethod.POST, "/api/questions",
                        objectMapper.writeValueAsString(multiple), csrf)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.type").value("MULTIPLE_CHOICE"))
                .andExpect(jsonPath("$.options.length()").value(4))
                .andExpect(jsonPath("$.options[0].isCorrect").value(true))
                .andExpect(jsonPath("$.options[2].isCorrect").value(true));

        Map<String, Object> trueFalse = baseRequest("TRUE_FALSE", "M3QB 判断题", List.of(
                option("正确", true),
                option("错误", false)));
        sendJson(teacher.session(), HttpMethod.POST, "/api/questions",
                        objectMapper.writeValueAsString(trueFalse), csrf)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.type").value("TRUE_FALSE"))
                .andExpect(jsonPath("$.options.length()").value(2))
                .andExpect(jsonPath("$.options[0].optionKey").value("A"))
                .andExpect(jsonPath("$.options[1].optionKey").value("B"));

        getAs(teacher.session(), "/api/questions/" + singleId)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stem").value("M3QB 单选题"))
                .andExpect(jsonPath("$.options[0].id").isNumber());
    }

    @Test
    void questionTypeRulesAreEnforced() throws Exception {
        LoginResult teacher = newTeacher("question.validator");
        CsrfPair csrf = fetchCsrf();

        expectInvalid(teacher, csrf,
                baseRequest("SINGLE_CHOICE", "两个正确项的单选", List.of(
                        option("A", true), option("B", true))),
                "options");
        expectInvalid(teacher, csrf,
                baseRequest("SINGLE_CHOICE", "没有正确项的单选", List.of(
                        option("A", false), option("B", false))),
                "options");
        expectInvalid(teacher, csrf,
                baseRequest("MULTIPLE_CHOICE", "没有正确项的多选", List.of(
                        option("A", false), option("B", false))),
                "options");
        expectInvalid(teacher, csrf,
                baseRequest("TRUE_FALSE", "三个选项的判断", List.of(
                        option("A", true), option("B", false), option("C", false))),
                "options");
        expectInvalid(teacher, csrf,
                baseRequest("TRUE_FALSE", "两个正确项的判断", List.of(
                        option("A", true), option("B", true))),
                "options");

        Map<String, Object> blankStem = baseRequest("SINGLE_CHOICE", "   ", List.of(
                option("A", true), option("B", false)));
        expectInvalid(teacher, csrf, blankStem, "stem");

        Map<String, Object> blankOption = baseRequest("SINGLE_CHOICE", "空选项", List.of(
                option("   ", true), option("B", false)));
        expectInvalid(teacher, csrf, blankOption, "options[0].content");

        List<Map<String, Object>> missingCorrectFlagOptions = new ArrayList<>();
        missingCorrectFlagOptions.add(option("A", true));
        Map<String, Object> missingFlag = new LinkedHashMap<>();
        missingFlag.put("content", "B");
        missingCorrectFlagOptions.add(missingFlag);
        expectInvalid(teacher, csrf,
                baseRequest("SINGLE_CHOICE", "缺少正确标记", missingCorrectFlagOptions),
                "options[1].isCorrect");

        Map<String, Object> oneOption = baseRequest("SINGLE_CHOICE", "只有一个选项", List.of(
                option("A", true)));
        expectInvalid(teacher, csrf, oneOption, "options");

        List<Map<String, Object>> nineOptions = new ArrayList<>();
        for (int index = 0; index < 9; index++) {
            nineOptions.add(option("选项 " + index, index == 0));
        }
        expectInvalid(teacher, csrf,
                baseRequest("SINGLE_CHOICE", "九个选项", nineOptions),
                "options");
    }

    @Test
    void questionsAreScopedToTheirOwnerAndTeacherRole() throws Exception {
        LoginResult owner = newTeacher("question.owner");
        LoginResult otherTeacher = newTeacher("question.other");
        createUser("question.student", "StudentPass1!", UserRole.STUDENT, true);
        LoginResult student = login("question.student", "StudentPass1!");
        LoginResult admin = loginAsSeededAdmin();
        CsrfPair ownerCsrf = fetchCsrf();
        CsrfPair otherCsrf = fetchCsrf();

        MvcResult created = sendJson(owner.session(), HttpMethod.POST, "/api/questions",
                        objectMapper.writeValueAsString(baseRequest("SINGLE_CHOICE",
                                "ownership-token-xyz 私有题目",
                                List.of(option("A", true), option("B", false)))), ownerCsrf)
                .andExpect(status().isCreated())
                .andReturn();
        long questionId = idOf(created);

        getAs(owner.session(), "/api/questions?keyword=ownership-token-xyz")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1));

        getAs(otherTeacher.session(), "/api/questions?keyword=ownership-token-xyz")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(0));

        getAs(otherTeacher.session(), "/api/questions/" + questionId)
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));

        String updateBody = objectMapper.writeValueAsString(baseRequest("SINGLE_CHOICE",
                "被越权修改", List.of(option("A", true), option("B", false))));
        sendJson(otherTeacher.session(), HttpMethod.PUT, "/api/questions/" + questionId,
                        updateBody, otherCsrf)
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));

        send(otherTeacher.session(), HttpMethod.DELETE, "/api/questions/" + questionId, otherCsrf)
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));

        getAs(owner.session(), "/api/questions/" + questionId)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stem").value("ownership-token-xyz 私有题目"));

        getAs(student.session(), "/api/questions")
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        getAs(admin.session(), "/api/questions")
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .get("/api/questions"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
    }

    @Test
    void teacherCanUpdateAndDeleteQuestionAndOptionsAreReplaced() throws Exception {
        LoginResult teacher = newTeacher("question.editor");
        CsrfPair csrf = fetchCsrf();

        MvcResult created = sendJson(teacher.session(), HttpMethod.POST, "/api/questions",
                        objectMapper.writeValueAsString(baseRequest("SINGLE_CHOICE",
                                "原始题干", List.of(option("A", true), option("B", false)))), csrf)
                .andExpect(status().isCreated())
                .andReturn();
        long questionId = idOf(created);
        String creationBody = created.getResponse().getContentAsString();
        List<Integer> oldOptionIds = JsonPath.read(creationBody, "$.options[*].id");

        Map<String, Object> update = baseRequest("MULTIPLE_CHOICE", "更新后的题干", List.of(
                option("新的 A", true),
                option("新的 B", false),
                option("新的 C", true)));
        update.put("explanation", "   ");
        MvcResult updated = sendJson(teacher.session(), HttpMethod.PUT, "/api/questions/" + questionId,
                        objectMapper.writeValueAsString(update), csrf)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.type").value("MULTIPLE_CHOICE"))
                .andExpect(jsonPath("$.stem").value("更新后的题干"))
                .andExpect(jsonPath("$.explanation").doesNotExist())
                .andExpect(jsonPath("$.options.length()").value(3))
                .andExpect(jsonPath("$.options[0].optionKey").value("A"))
                .andExpect(jsonPath("$.options[0].isCorrect").value(true))
                .andExpect(jsonPath("$.options[2].optionKey").value("C"))
                .andExpect(jsonPath("$.options[2].isCorrect").value(true))
                .andReturn();

        List<Integer> newOptionIds = JsonPath.read(updated.getResponse().getContentAsString(), "$.options[*].id");
        assertThat(newOptionIds).hasSize(3);
        assertThat(newOptionIds).doesNotContainAnyElementsOf(oldOptionIds);

        getAs(teacher.session(), "/api/questions/" + questionId)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.type").value("MULTIPLE_CHOICE"))
                .andExpect(jsonPath("$.stem").value("更新后的题干"));

        Map<String, Object> invalidUpdate = baseRequest("SINGLE_CHOICE", "非法更新", List.of(
                option("A", true), option("B", true)));
        sendJson(teacher.session(), HttpMethod.PUT, "/api/questions/" + questionId,
                        objectMapper.writeValueAsString(invalidUpdate), csrf)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        getAs(teacher.session(), "/api/questions/" + questionId)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stem").value("更新后的题干"));

        send(teacher.session(), HttpMethod.DELETE, "/api/questions/" + questionId, csrf)
                .andExpect(status().isNoContent());

        getAs(teacher.session(), "/api/questions/" + questionId)
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    void teacherCanFilterAndPageOwnQuestions() throws Exception {
        LoginResult teacher = newTeacher("question.lister");
        CsrfPair csrf = fetchCsrf();

        createQuestion(teacher, csrf, baseRequest("SINGLE_CHOICE", "m3filter algebra one",
                List.of(option("A", true), option("B", false))));
        createQuestion(teacher, csrf, baseRequest("MULTIPLE_CHOICE", "m3filter algebra two",
                List.of(option("A", true), option("B", true))));
        createQuestion(teacher, csrf, baseRequest("TRUE_FALSE", "m3filter geometry three",
                List.of(option("正确", true), option("错误", false))));

        getAs(teacher.session(), "/api/questions?keyword=m3filter&type=SINGLE_CHOICE")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].stem").value("m3filter algebra one"))
                .andExpect(jsonPath("$.items[0].options.length()").value(2));

        getAs(teacher.session(), "/api/questions?keyword=m3filter&type=MULTIPLE_CHOICE")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1));

        getAs(teacher.session(), "/api/questions?keyword=m3filter&type=TRUE_FALSE")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1));

        getAs(teacher.session(), "/api/questions?keyword=m3filter")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(3));

        getAs(teacher.session(), "/api/questions?keyword=m3filter&size=2&page=0")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(3))
                .andExpect(jsonPath("$.items.length()").value(2));

        getAs(teacher.session(), "/api/questions?keyword=m3filter&size=2&page=1")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(1));

        getAs(teacher.session(), "/api/questions?keyword=m3filter&size=101")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("size"));

        getAs(teacher.session(), "/api/questions?keyword=m3filter&page=-1")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("page"));

        getAs(teacher.session(), "/api/questions?type=ESSAY")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("type"));
    }

    private LoginResult newTeacher(String username) throws Exception {
        createUser(username, username, "TeacherPass1!", UserRole.TEACHER, true);
        return login(username, "TeacherPass1!");
    }

    private Map<String, Object> option(String content, boolean isCorrect) {
        Map<String, Object> option = new LinkedHashMap<>();
        option.put("content", content);
        option.put("isCorrect", isCorrect);
        return option;
    }

    private Map<String, Object> baseRequest(String type, String stem, List<Map<String, Object>> options) {
        Map<String, Object> request = new LinkedHashMap<>();
        request.put("type", type);
        request.put("stem", stem);
        request.put("explanation", "解析");
        request.put("options", options);
        return request;
    }

    private long idOf(MvcResult result) throws Exception {
        Number id = JsonPath.read(result.getResponse().getContentAsString(), "$.id");
        return id.longValue();
    }

    private void createQuestion(LoginResult teacher, CsrfPair csrf, Map<String, Object> request) throws Exception {
        sendJson(teacher.session(), HttpMethod.POST, "/api/questions",
                        objectMapper.writeValueAsString(request), csrf)
                .andExpect(status().isCreated());
    }

    private void expectInvalid(LoginResult teacher, CsrfPair csrf, Map<String, Object> request,
                               String expectedField) throws Exception {
        sendJson(teacher.session(), HttpMethod.POST, "/api/questions",
                        objectMapper.writeValueAsString(request), csrf)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[*].field", hasItem(expectedField)));
    }
}
