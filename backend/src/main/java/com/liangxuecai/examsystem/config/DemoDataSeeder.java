package com.liangxuecai.examsystem.config;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.util.List;

import com.liangxuecai.examsystem.exam.ExamRepository;
import com.liangxuecai.examsystem.exam.ExamService;
import com.liangxuecai.examsystem.exam.dto.AddExamQuestionRequest;
import com.liangxuecai.examsystem.exam.dto.ExamDetailResponse;
import com.liangxuecai.examsystem.exam.dto.ExamRequest;
import com.liangxuecai.examsystem.question.QuestionService;
import com.liangxuecai.examsystem.question.QuestionType;
import com.liangxuecai.examsystem.question.dto.QuestionOptionRequest;
import com.liangxuecai.examsystem.question.dto.QuestionRequest;
import com.liangxuecai.examsystem.question.dto.QuestionResponse;
import com.liangxuecai.examsystem.user.AppUser;
import com.liangxuecai.examsystem.user.AppUserRepository;
import com.liangxuecai.examsystem.user.UserRole;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Optional local-demo data. Enabled only when APP_SEED_DEMO=true. Existing
 * accounts are never modified and the demo exam is created once per teacher.
 */
@Component
@ConditionalOnProperty(name = "app.seed-demo", havingValue = "true")
public class DemoDataSeeder implements ApplicationRunner {

    public static final String DEMO_TEACHER_USERNAME = "demo.teacher";
    public static final String DEMO_STUDENT_USERNAME = "demo.student";
    public static final String DEMO_PASSWORD = "DemoPass1!";
    public static final String DEMO_EXAM_TITLE = "演示考试（自动生成）";

    private static final Logger log = LoggerFactory.getLogger(DemoDataSeeder.class);

    private final AppUserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final QuestionService questionService;
    private final ExamService examService;
    private final ExamRepository examRepository;
    private final Clock clock;

    public DemoDataSeeder(AppUserRepository userRepository,
                          PasswordEncoder passwordEncoder,
                          QuestionService questionService,
                          ExamService examService,
                          ExamRepository examRepository,
                          Clock clock) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.questionService = questionService;
        this.examService = examService;
        this.examRepository = examRepository;
        this.clock = clock;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        AppUser teacher = ensureUser(DEMO_TEACHER_USERNAME, "演示教师", UserRole.TEACHER);
        ensureUser(DEMO_STUDENT_USERNAME, "演示学生", UserRole.STUDENT);
        if (teacher == null) {
            log.warn("Demo exam seed skipped: '{}' is not a usable teacher account", DEMO_TEACHER_USERNAME);
            return;
        }
        if (examRepository.existsByOwnerIdAndTitle(teacher.getId(), DEMO_EXAM_TITLE)) {
            return;
        }

        Instant now = Instant.now(clock);
        QuestionResponse single = questionService.createQuestion(
                new QuestionRequest(
                        QuestionType.SINGLE_CHOICE,
                        "演示题：2 + 2 = ?",
                        "2 + 2 = 4。",
                        List.of(
                                new QuestionOptionRequest("4", true),
                                new QuestionOptionRequest("5", false))),
                teacher.getId());
        QuestionResponse multiple = questionService.createQuestion(
                new QuestionRequest(
                        QuestionType.MULTIPLE_CHOICE,
                        "演示题：以下哪些是偶数？",
                        "2 和 4 都是偶数。",
                        List.of(
                                new QuestionOptionRequest("2", true),
                                new QuestionOptionRequest("3", false),
                                new QuestionOptionRequest("4", true))),
                teacher.getId());
        QuestionResponse trueFalse = questionService.createQuestion(
                new QuestionRequest(
                        QuestionType.TRUE_FALSE,
                        "演示题：地球是圆的。",
                        "地球是球体。",
                        List.of(
                                new QuestionOptionRequest("正确", true),
                                new QuestionOptionRequest("错误", false))),
                teacher.getId());

        ExamDetailResponse exam = examService.createExam(
                new ExamRequest(
                        DEMO_EXAM_TITLE,
                        "M8 演示数据：用于展示开始作答、自动保存、交卷、成绩与统计。",
                        60,
                        now.minusSeconds(300),
                        now.plusSeconds(30L * 24 * 3600),
                        new BigDecimal("10.00")),
                teacher.getId());
        examService.addQuestion(exam.id(),
                new AddExamQuestionRequest(single.id(), new BigDecimal("5.00")), teacher.getId());
        examService.addQuestion(exam.id(),
                new AddExamQuestionRequest(multiple.id(), new BigDecimal("5.00")), teacher.getId());
        examService.addQuestion(exam.id(),
                new AddExamQuestionRequest(trueFalse.id(), new BigDecimal("5.00")), teacher.getId());
        examService.publishExam(exam.id(), teacher.getId());
        log.info("Created demo exam '{}' (id={}) with 3 questions", DEMO_EXAM_TITLE, exam.id());
    }

    private AppUser ensureUser(String username, String displayName, UserRole role) {
        return userRepository.findByUsername(username)
                .map(existing -> {
                    if (existing.getRole() != role) {
                        log.warn("Demo seed skipped '{}': existing account has role {}", username, existing.getRole());
                        return null;
                    }
                    if (!existing.isEnabled()) {
                        log.warn("Demo seed found disabled account '{}'; login will not work until re-enabled", username);
                    }
                    return existing;
                })
                .orElseGet(() -> {
                    AppUser created = userRepository.saveAndFlush(new AppUser(
                            username,
                            passwordEncoder.encode(DEMO_PASSWORD),
                            displayName,
                            role,
                            true));
                    log.info("Created demo {} account '{}'", role, username);
                    return created;
                });
    }
}
