package com.liangxuecai.examsystem.attempt;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import com.liangxuecai.examsystem.attempt.dto.AttemptAnswerResponse;
import com.liangxuecai.examsystem.attempt.dto.AttemptQuestionOptionResponse;
import com.liangxuecai.examsystem.attempt.dto.AttemptQuestionResponse;
import com.liangxuecai.examsystem.attempt.dto.AttemptResultResponse;
import com.liangxuecai.examsystem.attempt.dto.AttemptReviewOptionResponse;
import com.liangxuecai.examsystem.attempt.dto.AttemptReviewResponse;
import com.liangxuecai.examsystem.attempt.dto.AttemptStartResponse;
import com.liangxuecai.examsystem.attempt.dto.AttemptStateResponse;
import com.liangxuecai.examsystem.attempt.dto.SaveAnswerRequest;
import com.liangxuecai.examsystem.attempt.dto.SaveAnswerResponse;
import com.liangxuecai.examsystem.attempt.dto.SubmitAnswerRequest;
import com.liangxuecai.examsystem.attempt.dto.SubmitAttemptRequest;
import com.liangxuecai.examsystem.attempt.dto.SubmitAttemptResponse;
import com.liangxuecai.examsystem.common.ApiException;
import com.liangxuecai.examsystem.common.FieldViolation;
import com.liangxuecai.examsystem.exam.Exam;
import com.liangxuecai.examsystem.exam.ExamQuestion;
import com.liangxuecai.examsystem.exam.ExamQuestionOption;
import com.liangxuecai.examsystem.exam.ExamQuestionRepository;
import com.liangxuecai.examsystem.exam.ExamRepository;
import com.liangxuecai.examsystem.exam.ExamStatus;
import com.liangxuecai.examsystem.question.QuestionType;
import org.springframework.data.domain.PageRequest;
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

    @Transactional(noRollbackFor = ApiException.class)
    public AttemptStartResult startAttempt(Long examId, Long studentId) {
        // Locking the exam row serializes concurrent starts for the same exam. The
        // unique (exam_id, student_id) constraint remains the final safety net.
        Exam exam = examRepository.findByIdForUpdate(examId)
                .orElseThrow(() -> notFound("考试不存在"));
        if (exam.getStatus() != ExamStatus.PUBLISHED) {
            throw notFound("考试不存在");
        }

        Instant now = now();
        Optional<ExamAttempt> existing = examAttemptRepository.findByExamIdAndStudentId(examId, studentId);
        if (existing.isPresent()) {
            ExamAttempt attempt = existing.get();
            if (attempt.getStatus() == AttemptStatus.SUBMITTED) {
                throw alreadySubmitted();
            }
            if (!now.isBefore(attempt.getDeadlineAt())) {
                ExamAttempt locked = examAttemptRepository.lockOwnedById(attempt.getId(), studentId)
                        .orElseThrow(() -> notFound("作答不存在"));
                if (locked.getStatus() == AttemptStatus.IN_PROGRESS
                        && !now.isBefore(locked.getDeadlineAt())) {
                    settleTimeout(locked);
                }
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

    @Transactional(noRollbackFor = ApiException.class)
    public AttemptStateResponse getAttemptState(Long attemptId, Long studentId) {
        ExamAttempt attempt = examAttemptRepository.lockOwnedById(attemptId, studentId)
                .orElseThrow(() -> notFound("作答不存在"));
        if (attempt.getStatus() == AttemptStatus.SUBMITTED) {
            throw alreadySubmitted();
        }
        Instant now = now();
        if (!now.isBefore(attempt.getDeadlineAt())) {
            // Settle before returning the conflict so a timed-out attempt can never
            // be read as still editable just because the scheduler has not run yet.
            settleTimeout(attempt);
            throw alreadySubmitted();
        }
        Exam exam = examRepository.findById(attempt.getExamId())
                .orElseThrow(() -> notFound("考试不存在"));
        List<ExamQuestion> questions = loadQuestions(exam.getId());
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
                now(),
                questionResponses,
                answers);
    }

    @Transactional(noRollbackFor = ApiException.class)
    public SaveAnswerResponse saveAnswer(Long attemptId, Long examQuestionId,
                                         SaveAnswerRequest request, Long studentId) {
        ExamAttempt attempt = examAttemptRepository.lockOwnedById(attemptId, studentId)
                .orElseThrow(() -> notFound("作答不存在"));
        if (attempt.getStatus() == AttemptStatus.SUBMITTED) {
            throw alreadySubmitted();
        }
        Instant now = now();
        if (!now.isBefore(attempt.getDeadlineAt())) {
            // The incoming selection is ignored. The stored answers are settled as
            // TIMEOUT, then the stale write is rejected.
            settleTimeout(attempt);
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

        List<ExamQuestionOption> options = sortedOptions(question);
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

    public SubmitAttemptResponse submitAttempt(Long attemptId, SubmitAttemptRequest request, Long studentId) {
        ExamAttempt attempt = examAttemptRepository.lockOwnedById(attemptId, studentId)
                .orElseThrow(() -> notFound("作答不存在"));
        if (attempt.getStatus() == AttemptStatus.SUBMITTED) {
            return toSubmitResponse(attempt);
        }
        Instant now = now();
        if (!now.isBefore(attempt.getDeadlineAt())) {
            // The snapshot is intentionally ignored after the deadline.
            return settleTimeout(attempt);
        }

        List<ExamQuestion> questions = loadQuestions(attempt.getExamId());
        Map<Long, Set<Long>> selections;
        if (request != null && request.answers() != null) {
            selections = validateSnapshot(request.answers(), questions);
            replaceStoredAnswers(attempt.getId(), selections, now);
        } else {
            selections = storedSelections(attempt.getId());
        }
        GradeResult grade = grade(questions, selections);
        applySubmission(attempt, now, SubmitReason.MANUAL, grade);
        return toSubmitResponse(attempt);
    }

    public AttemptResultResponse getAttemptResult(Long attemptId, Long studentId) {
        ExamAttempt attempt = examAttemptRepository.lockOwnedById(attemptId, studentId)
                .orElseThrow(() -> notFound("作答不存在"));
        Instant now = now();
        if (attempt.getStatus() == AttemptStatus.IN_PROGRESS) {
            if (!now.isBefore(attempt.getDeadlineAt())) {
                settleTimeout(attempt);
            } else {
                throw conflict("ATTEMPT_NOT_SUBMITTED", "本次作答尚未提交");
            }
        }
        Exam exam = examRepository.findById(attempt.getExamId())
                .orElseThrow(() -> notFound("考试不存在"));
        boolean reviewAvailable = !now.isBefore(exam.getEndAt());
        List<AttemptReviewResponse> review = null;
        if (reviewAvailable) {
            review = buildReview(loadQuestions(exam.getId()), storedSelections(attempt.getId()));
        }
        Boolean passed = exam.getPassScore() == null
                ? null
                : attempt.getScore().compareTo(exam.getPassScore()) >= 0;
        return new AttemptResultResponse(
                attempt.getId(),
                exam.getId(),
                exam.getTitle(),
                money(attempt.getScore()),
                money(attempt.getMaxScore()),
                exam.getPassScore(),
                passed,
                attempt.getSubmittedAt(),
                attempt.getSubmitReason(),
                exam.getEndAt(),
                reviewAvailable,
                review);
    }

    @Transactional(readOnly = true)
    public List<Long> findOverdueAttemptIds(int limit) {
        return examAttemptRepository.findOverdueAttemptIds(
                AttemptStatus.IN_PROGRESS,
                now(),
                PageRequest.of(0, limit));
    }

    public void settleOverdueAttemptsForExam(Long examId) {
        List<Long> attemptIds = examAttemptRepository.findOverdueAttemptIdsForExam(
                examId, AttemptStatus.IN_PROGRESS, now());
        for (Long attemptId : attemptIds) {
            settleOverdueAttempt(attemptId);
        }
    }

    public void settleOverdueAttempt(Long attemptId) {
        ExamAttempt attempt = examAttemptRepository.lockById(attemptId).orElse(null);
        if (attempt == null || attempt.getStatus() != AttemptStatus.IN_PROGRESS) {
            return;
        }
        if (now().isBefore(attempt.getDeadlineAt())) {
            return;
        }
        settleTimeout(attempt);
    }

    private SubmitAttemptResponse settleTimeout(ExamAttempt attempt) {
        List<ExamQuestion> questions = loadQuestions(attempt.getExamId());
        GradeResult grade = grade(questions, storedSelections(attempt.getId()));
        applySubmission(attempt, attempt.getDeadlineAt(), SubmitReason.TIMEOUT, grade);
        return toSubmitResponse(attempt);
    }

    private Map<Long, Set<Long>> validateSnapshot(List<SubmitAnswerRequest> answers,
                                                   List<ExamQuestion> questions) {
        Map<Long, ExamQuestion> questionsById = questions.stream()
                .collect(Collectors.toMap(ExamQuestion::getId, Function.identity()));
        Map<Long, Set<Long>> selections = new LinkedHashMap<>();
        for (int index = 0; index < answers.size(); index++) {
            SubmitAnswerRequest answer = answers.get(index);
            String prefix = "answers[" + index + "]";
            if (answer == null) {
                throw validation(prefix, "答案项不能为空");
            }
            Long examQuestionId = answer.examQuestionId();
            if (examQuestionId == null) {
                throw validation(prefix + ".examQuestionId", "题目不能为空");
            }
            if (selections.containsKey(examQuestionId)) {
                throw validation(prefix + ".examQuestionId", "同一道题不能提交多次");
            }
            ExamQuestion question = questionsById.get(examQuestionId);
            if (question == null) {
                throw validation(prefix + ".examQuestionId", "题目不属于本次考试");
            }
            List<Long> selectedIds = answer.selectedOptionIds();
            if (selectedIds == null) {
                throw validation(prefix + ".selectedOptionIds", "选项列表不能为空");
            }
            Set<Long> selectedSet = new LinkedHashSet<>(selectedIds);
            if (selectedSet.size() != selectedIds.size()) {
                throw validation(prefix + ".selectedOptionIds", "所选选项不能重复");
            }
            List<ExamQuestionOption> options = sortedOptions(question);
            Set<Long> validOptionIds = options.stream()
                    .map(ExamQuestionOption::getId)
                    .collect(Collectors.toSet());
            if (!validOptionIds.containsAll(selectedSet)) {
                throw validation(prefix + ".selectedOptionIds", "选项不属于该题目");
            }
            if (question.getType() != QuestionType.MULTIPLE_CHOICE && selectedSet.size() > 1) {
                throw validation(prefix + ".selectedOptionIds", "单选题和判断题最多选择 1 个选项");
            }
            selections.put(examQuestionId, selectedSet);
        }
        return selections;
    }

    private List<AttemptReviewResponse> buildReview(List<ExamQuestion> questions,
                                                    Map<Long, Set<Long>> selections) {
        return questions.stream()
                .map(question -> {
                    List<ExamQuestionOption> options = sortedOptions(question);
                    Set<Long> selected = selections.getOrDefault(question.getId(), Set.of());
                    Set<Long> correct = options.stream()
                            .filter(ExamQuestionOption::isCorrect)
                            .map(ExamQuestionOption::getId)
                            .collect(Collectors.toSet());
                    List<Long> selectedIds = options.stream()
                            .map(ExamQuestionOption::getId)
                            .filter(selected::contains)
                            .toList();
                    List<Long> correctIds = options.stream()
                            .filter(ExamQuestionOption::isCorrect)
                            .map(ExamQuestionOption::getId)
                            .toList();
                    BigDecimal earnedScore = !correct.isEmpty() && selected.equals(correct)
                            ? money(question.getScore())
                            : money(BigDecimal.ZERO);
                    List<AttemptReviewOptionResponse> optionResponses = options.stream()
                            .map(option -> new AttemptReviewOptionResponse(
                                    option.getId(),
                                    option.getOptionKey(),
                                    option.getContent(),
                                    option.isCorrect(),
                                    option.getSortOrder()))
                            .toList();
                    return new AttemptReviewResponse(
                            question.getId(),
                            question.getSortOrder(),
                            question.getType(),
                            question.getStem(),
                            money(question.getScore()),
                            earnedScore,
                            selectedIds,
                            correctIds,
                            question.getExplanation(),
                            optionResponses);
                })
                .toList();
    }

    private void replaceStoredAnswers(Long attemptId, Map<Long, Set<Long>> selections, Instant now) {
        List<AttemptAnswerOption> existing = answerOptionRepository.findByAttemptId(attemptId);
        if (!existing.isEmpty()) {
            answerOptionRepository.deleteAll(existing);
            answerOptionRepository.flush();
        }
        List<AttemptAnswerOption> rows = new ArrayList<>();
        for (Map.Entry<Long, Set<Long>> entry : selections.entrySet()) {
            for (Long optionId : entry.getValue()) {
                rows.add(new AttemptAnswerOption(attemptId, entry.getKey(), optionId, now));
            }
        }
        if (!rows.isEmpty()) {
            answerOptionRepository.saveAllAndFlush(rows);
        }
    }

    private Map<Long, Set<Long>> storedSelections(Long attemptId) {
        Map<Long, Set<Long>> selections = new LinkedHashMap<>();
        for (AttemptAnswerOption row : answerOptionRepository.findByAttemptId(attemptId)) {
            selections.computeIfAbsent(row.getExamQuestionId(), key -> new LinkedHashSet<>())
                    .add(row.getOptionId());
        }
        return selections;
    }

    private GradeResult grade(List<ExamQuestion> questions, Map<Long, Set<Long>> selections) {
        BigDecimal score = BigDecimal.ZERO;
        BigDecimal maxScore = BigDecimal.ZERO;
        for (ExamQuestion question : questions) {
            maxScore = maxScore.add(question.getScore());
            Set<Long> correct = question.getOptions().stream()
                    .filter(ExamQuestionOption::isCorrect)
                    .map(ExamQuestionOption::getId)
                    .collect(Collectors.toSet());
            Set<Long> selected = selections.getOrDefault(question.getId(), Set.of());
            if (!correct.isEmpty() && selected.equals(correct)) {
                score = score.add(question.getScore());
            }
        }
        return new GradeResult(money(score), money(maxScore));
    }

    private void applySubmission(ExamAttempt attempt, Instant submittedAt,
                                 SubmitReason reason, GradeResult grade) {
        attempt.setStatus(AttemptStatus.SUBMITTED);
        attempt.setSubmittedAt(submittedAt);
        attempt.setSubmitReason(reason);
        attempt.setScore(grade.score());
        attempt.setMaxScore(grade.maxScore());
        examAttemptRepository.saveAndFlush(attempt);
    }

    private SubmitAttemptResponse toSubmitResponse(ExamAttempt attempt) {
        return new SubmitAttemptResponse(
                attempt.getId(),
                attempt.getStatus(),
                money(attempt.getScore()),
                money(attempt.getMaxScore()),
                attempt.getSubmittedAt(),
                attempt.getSubmitReason());
    }

    private List<ExamQuestion> loadQuestions(Long examId) {
        return examQuestionRepository.findByExamIdOrderBySortOrderAsc(examId);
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
        List<AttemptQuestionOptionResponse> options = sortedOptions(question).stream()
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
        return sortedOptions(question).stream()
                .map(ExamQuestionOption::getId)
                .filter(selected::contains)
                .toList();
    }

    private List<ExamQuestionOption> sortedOptions(ExamQuestion question) {
        return question.getOptions().stream()
                .sorted(Comparator.comparingInt(ExamQuestionOption::getSortOrder))
                .toList();
    }

    private static BigDecimal money(BigDecimal value) {
        return value == null ? null : value.setScale(2, RoundingMode.UNNECESSARY);
    }

    private Instant now() {
        return Instant.now(clock).truncatedTo(ChronoUnit.MICROS);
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

    private record GradeResult(BigDecimal score, BigDecimal maxScore) {
    }
}
