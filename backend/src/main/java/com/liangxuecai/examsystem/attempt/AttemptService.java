package com.liangxuecai.examsystem.attempt;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import com.liangxuecai.examsystem.attempt.dto.AttemptAnswerResponse;
import com.liangxuecai.examsystem.attempt.dto.AttemptQuestionOptionResponse;
import com.liangxuecai.examsystem.attempt.dto.AttemptQuestionResponse;
import com.liangxuecai.examsystem.attempt.dto.AttemptStartResponse;
import com.liangxuecai.examsystem.attempt.dto.AttemptStateResponse;
import com.liangxuecai.examsystem.attempt.dto.SaveAnswerRequest;
import com.liangxuecai.examsystem.attempt.dto.SaveAnswerResponse;
import com.liangxuecai.examsystem.common.ApiException;
import com.liangxuecai.examsystem.common.FieldViolation;
import com.liangxuecai.examsystem.exam.Exam;
import com.liangxuecai.examsystem.exam.ExamQuestion;
import com.liangxuecai.examsystem.exam.ExamQuestionOption;
import com.liangxuecai.examsystem.exam.ExamQuestionRepository;
import com.liangxuecai.examsystem.exam.ExamRepository;
import com.liangxuecai.examsystem.exam.ExamStatus;
import com.liangxuecai.examsystem.question.QuestionType;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class AttemptService {

    private final ExamRepository examRepository;
    private final ExamAttemptRepository examAttemptRepository;
    private final ExamQuestionRepository examQuestionRepository;
    private final AttemptAnswerOptionRepository answerOptionRepository;
    private final Clock clock;

    public AttemptService(ExamRepository examRepository,
                          ExamAttemptRepository examAttemptRepository,
                          ExamQuestionRepository examQuestionRepository,
                          AttemptAnswerOptionRepository answerOptionRepository,
                          Clock clock) {
        this.examRepository = examRepository;
        this.examAttemptRepository = examAttemptRepository;
        this.examQuestionRepository = examQuestionRepository;
        this.answerOptionRepository = answerOptionRepository;
        this.clock = clock;
    }

    public AttemptStartResult startAttempt(Long examId, Long studentId) {
        // Locking the exam row serializes concurrent starts for the same exam. The
        // unique (exam_id, student_id) constraint remains the final safety net.
        Exam exam = examRepository.findByIdForUpdate(examId)
                .orElseThrow(() -> notFound("考试不存在"));
        if (exam.getStatus() != ExamStatus.PUBLISHED) {
            throw notFound("考试不存在");
        }

        Instant now = Instant.now(clock);
        Optional<ExamAttempt> existing = examAttemptRepository.findByExamIdAndStudentId(examId, studentId);
        if (existing.isPresent()) {
            ExamAttempt attempt = existing.get();
            if (attempt.getStatus() == AttemptStatus.SUBMITTED) {
                throw alreadySubmitted();
            }
            return new AttemptStartResult(toStartResponse(attempt, exam, now), false);
        }

        if (now.isBefore(exam.getStartAt())) {
            throw conflict("EXAM_NOT_STARTED", "考试尚未开始");
        }
        if (!now.isBefore(exam.getEndAt())) {
            throw conflict("EXAM_ENDED", "考试已结束");
        }

        Instant deadlineAt = now.plus(Duration.ofMinutes(exam.getDurationMinutes()));
        if (deadlineAt.isAfter(exam.getEndAt())) {
            deadlineAt = exam.getEndAt();
        }
        ExamAttempt attempt = new ExamAttempt(exam.getId(), studentId, now, deadlineAt);
        examAttemptRepository.saveAndFlush(attempt);
        return new AttemptStartResult(toStartResponse(attempt, exam, now), true);
    }

    @Transactional(readOnly = true)
    public AttemptStateResponse getAttemptState(Long attemptId, Long studentId) {
        ExamAttempt attempt = examAttemptRepository.findByIdAndStudentId(attemptId, studentId)
                .orElseThrow(() -> notFound("作答不存在"));
        if (attempt.getStatus() == AttemptStatus.SUBMITTED) {
            throw alreadySubmitted();
        }
        Exam exam = examRepository.findById(attempt.getExamId())
                .orElseThrow(() -> notFound("考试不存在"));
        List<ExamQuestion> questions = examQuestionRepository.findByExamIdOrderBySortOrderAsc(exam.getId());
        List<AttemptAnswerOption> answerRows = answerOptionRepository.findByAttemptId(attemptId);
        Map<Long, List<Long>> selectedByQuestion = answerRows.stream()
                .collect(Collectors.groupingBy(
                        AttemptAnswerOption::getExamQuestionId,
                        Collectors.mapping(AttemptAnswerOption::getOptionId, Collectors.toList())));

        List<AttemptQuestionResponse> questionResponses = questions.stream()
                .map(this::toQuestionResponse)
                .toList();
        List<AttemptAnswerResponse> answers = questions.stream()
                .filter(question -> selectedByQuestion.containsKey(question.getId()))
                .map(question -> new AttemptAnswerResponse(
                        question.getId(),
                        orderedSelectedOptionIds(question, selectedByQuestion.get(question.getId()))))
                .toList();

        return new AttemptStateResponse(
                attempt.getId(),
                exam.getId(),
                exam.getTitle(),
                attempt.getStatus(),
                attempt.getStartedAt(),
                attempt.getDeadlineAt(),
                Instant.now(clock),
                questionResponses,
                answers);
    }

    public SaveAnswerResponse saveAnswer(Long attemptId, Long examQuestionId,
                                         SaveAnswerRequest request, Long studentId) {
        ExamAttempt attempt = examAttemptRepository.lockOwnedById(attemptId, studentId)
                .orElseThrow(() -> notFound("作答不存在"));
        if (attempt.getStatus() == AttemptStatus.SUBMITTED) {
            throw alreadySubmitted();
        }
        Instant now = Instant.now(clock);
        if (!now.isBefore(attempt.getDeadlineAt())) {
            // M6 will also settle the attempt to SUBMITTED(TIMEOUT) here. M5 rejects
            // the write so an expired attempt can never change its saved answers.
            throw conflict("EXAM_TIME_UP", "考试时间已到，不能再保存答案");
        }

        ExamQuestion question = examQuestionRepository.findByIdAndExamId(examQuestionId, attempt.getExamId())
                .orElseThrow(() -> validation("examQuestionId", "题目不属于本次考试"));
        List<Long> selectedIds = request.selectedOptionIds();
        if (selectedIds == null) {
            throw validation("selectedOptionIds", "选项列表不能为空");
        }
        Set<Long> selectedSet = new HashSet<>(selectedIds);
        if (selectedSet.size() != selectedIds.size()) {
            throw validation("selectedOptionIds", "所选选项不能重复");
        }

        List<ExamQuestionOption> options = question.getOptions().stream()
                .sorted(Comparator.comparingInt(ExamQuestionOption::getSortOrder))
                .toList();
        Set<Long> validOptionIds = options.stream()
                .map(ExamQuestionOption::getId)
                .collect(Collectors.toSet());
        if (!validOptionIds.containsAll(selectedSet)) {
            throw validation("selectedOptionIds", "选项不属于该题目");
        }
        if (question.getType() != QuestionType.MULTIPLE_CHOICE && selectedSet.size() > 1) {
            throw validation("selectedOptionIds", "单选题和判断题最多选择 1 个选项");
        }
        List<Long> orderedSelectedIds = options.stream()
                .map(ExamQuestionOption::getId)
                .filter(selectedSet::contains)
                .toList();

        List<AttemptAnswerOption> existing =
                answerOptionRepository.findByAttemptIdAndExamQuestionId(attemptId, examQuestionId);
        if (!existing.isEmpty()) {
            answerOptionRepository.deleteAll(existing);
            answerOptionRepository.flush();
        }
        if (!orderedSelectedIds.isEmpty()) {
            List<AttemptAnswerOption> rows = orderedSelectedIds.stream()
                    .map(optionId -> new AttemptAnswerOption(attemptId, examQuestionId, optionId, now))
                    .toList();
            answerOptionRepository.saveAllAndFlush(rows);
        }
        return new SaveAnswerResponse(examQuestionId, orderedSelectedIds, now, now);
    }

    private AttemptStartResponse toStartResponse(ExamAttempt attempt, Exam exam, Instant serverTime) {
        return new AttemptStartResponse(
                attempt.getId(),
                exam.getId(),
                exam.getTitle(),
                attempt.getStatus(),
                attempt.getStartedAt(),
                attempt.getDeadlineAt(),
                serverTime);
    }

    private AttemptQuestionResponse toQuestionResponse(ExamQuestion question) {
        List<AttemptQuestionOptionResponse> options = question.getOptions().stream()
                .sorted(Comparator.comparingInt(ExamQuestionOption::getSortOrder))
                .map(option -> new AttemptQuestionOptionResponse(
                        option.getId(),
                        option.getOptionKey(),
                        option.getContent(),
                        option.getSortOrder()))
                .toList();
        return new AttemptQuestionResponse(
                question.getId(),
                question.getSortOrder(),
                question.getType(),
                question.getStem(),
                money(question.getScore()),
                options);
    }

    private List<Long> orderedSelectedOptionIds(ExamQuestion question, List<Long> selectedIds) {
        Set<Long> selected = new HashSet<>(selectedIds);
        return question.getOptions().stream()
                .sorted(Comparator.comparingInt(ExamQuestionOption::getSortOrder))
                .map(ExamQuestionOption::getId)
                .filter(selected::contains)
                .toList();
    }

    private static BigDecimal money(BigDecimal value) {
        return value == null ? null : value.setScale(2, RoundingMode.UNNECESSARY);
    }

    private static ApiException alreadySubmitted() {
        return new ApiException(HttpStatus.CONFLICT, "ATTEMPT_ALREADY_SUBMITTED", "本次作答已提交");
    }

    private static ApiException conflict(String code, String message) {
        return new ApiException(HttpStatus.CONFLICT, code, message);
    }

    private static ApiException notFound(String message) {
        return new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", message);
    }

    private static ApiException validation(String field, String message) {
        return new ApiException(
                HttpStatus.BAD_REQUEST,
                "VALIDATION_FAILED",
                "请求参数校验失败",
                List.of(new FieldViolation(field, message)));
    }
}
