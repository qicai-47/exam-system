package com.liangxuecai.examsystem.attempt;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import com.liangxuecai.examsystem.attempt.dto.ExamStatsResponse;
import com.liangxuecai.examsystem.attempt.dto.QuestionStatsResponse;
import com.liangxuecai.examsystem.attempt.dto.ScoreDistributionResponse;
import com.liangxuecai.examsystem.attempt.dto.TeacherAttemptResponse;
import com.liangxuecai.examsystem.common.ApiException;
import com.liangxuecai.examsystem.common.PageResponse;
import com.liangxuecai.examsystem.exam.Exam;
import com.liangxuecai.examsystem.exam.ExamQuestion;
import com.liangxuecai.examsystem.exam.ExamQuestionOption;
import com.liangxuecai.examsystem.exam.ExamQuestionRepository;
import com.liangxuecai.examsystem.exam.ExamRepository;
import com.liangxuecai.examsystem.exam.ExamStatus;
import com.liangxuecai.examsystem.user.AppUser;
import com.liangxuecai.examsystem.user.AppUserRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class TeacherResultService {

    private static final List<String> DISTRIBUTION_LABELS = List.of(
            "0-59%", "60-69%", "70-79%", "80-89%", "90-100%");

    private final ExamRepository examRepository;
    private final ExamAttemptRepository examAttemptRepository;
    private final ExamQuestionRepository examQuestionRepository;
    private final AttemptAnswerOptionRepository answerOptionRepository;
    private final AppUserRepository appUserRepository;
    private final AttemptService attemptService;

    public TeacherResultService(ExamRepository examRepository,
                                ExamAttemptRepository examAttemptRepository,
                                ExamQuestionRepository examQuestionRepository,
                                AttemptAnswerOptionRepository answerOptionRepository,
                                AppUserRepository appUserRepository,
                                AttemptService attemptService) {
        this.examRepository = examRepository;
        this.examAttemptRepository = examAttemptRepository;
        this.examQuestionRepository = examQuestionRepository;
        this.answerOptionRepository = answerOptionRepository;
        this.appUserRepository = appUserRepository;
        this.attemptService = attemptService;
    }

    public PageResponse<TeacherAttemptResponse> listAttempts(Long examId, Long ownerId,
                                                            int page, int size) {
        requireVisibleOwnedExam(examId, ownerId);
        attemptService.settleOverdueAttemptsForExam(examId);

        PageRequest pageable = PageRequest.of(
                page,
                size,
                Sort.by(Sort.Order.desc("submittedAt").nullsLast(), Sort.Order.desc("id")));
        Page<ExamAttempt> attempts = examAttemptRepository.findPageByExamId(examId, pageable);
        List<Long> studentIds = attempts.getContent().stream()
                .map(ExamAttempt::getStudentId)
                .distinct()
                .toList();
        Map<Long, AppUser> students = appUserRepository.findAllById(studentIds).stream()
                .collect(Collectors.toMap(AppUser::getId, Function.identity()));
        List<TeacherAttemptResponse> items = attempts.getContent().stream()
                .map(attempt -> {
                    AppUser student = students.get(attempt.getStudentId());
                    return new TeacherAttemptResponse(
                            attempt.getId(),
                            attempt.getStudentId(),
                            student == null ? null : student.getUsername(),
                            student == null ? null : student.getDisplayName(),
                            attempt.getStatus(),
                            attempt.getStartedAt(),
                            attempt.getDeadlineAt(),
                            attempt.getSubmittedAt(),
                            attempt.getSubmitReason(),
                            money(attempt.getScore()),
                            money(attempt.getMaxScore()));
                })
                .toList();
        return new PageResponse<>(items, page, size, attempts.getTotalElements());
    }

    public ExamStatsResponse getStats(Long examId, Long ownerId) {
        Exam exam = requireVisibleOwnedExam(examId, ownerId);
        attemptService.settleOverdueAttemptsForExam(examId);

        List<ExamAttempt> attempts = examAttemptRepository.findAllByExamId(examId);
        List<ExamAttempt> submitted = attempts.stream()
                .filter(attempt -> attempt.getStatus() == AttemptStatus.SUBMITTED)
                .toList();
        int submittedCount = submitted.size();

        BigDecimal averageScore = null;
        BigDecimal highestScore = null;
        BigDecimal lowestScore = null;
        BigDecimal passRate = null;
        int[] buckets = new int[DISTRIBUTION_LABELS.size()];
        if (!submitted.isEmpty()) {
            BigDecimal sum = BigDecimal.ZERO;
            for (ExamAttempt attempt : submitted) {
                BigDecimal score = attempt.getScore();
                sum = sum.add(score);
                highestScore = highestScore == null || score.compareTo(highestScore) > 0
                        ? score
                        : highestScore;
                lowestScore = lowestScore == null || score.compareTo(lowestScore) < 0
                        ? score
                        : lowestScore;
                buckets[bucketIndex(score, attempt.getMaxScore())]++;
            }
            averageScore = sum.divide(BigDecimal.valueOf(submittedCount), 2, RoundingMode.HALF_UP);
            if (exam.getPassScore() != null) {
                long passed = submitted.stream()
                        .filter(attempt -> attempt.getScore().compareTo(exam.getPassScore()) >= 0)
                        .count();
                passRate = BigDecimal.valueOf(passed)
                        .divide(BigDecimal.valueOf(submittedCount), 4, RoundingMode.HALF_UP);
            }
        }

        List<ScoreDistributionResponse> distribution = new ArrayList<>();
        for (int index = 0; index < DISTRIBUTION_LABELS.size(); index++) {
            distribution.add(new ScoreDistributionResponse(DISTRIBUTION_LABELS.get(index), buckets[index]));
        }

        List<ExamQuestion> questions = examQuestionRepository.findByExamIdOrderBySortOrderAsc(examId);
        Map<Long, Map<Long, Set<Long>>> selections = selectionsByAttempt(submitted);
        List<QuestionStatsResponse> questionStats = new ArrayList<>();
        for (ExamQuestion question : questions) {
            List<ExamQuestionOption> options = sortedOptions(question);
            Set<Long> correct = options.stream()
                    .filter(ExamQuestionOption::isCorrect)
                    .map(ExamQuestionOption::getId)
                    .collect(Collectors.toSet());
            int answeredCount = 0;
            int correctCount = 0;
            for (ExamAttempt attempt : submitted) {
                Set<Long> selected = selections
                        .getOrDefault(attempt.getId(), Map.of())
                        .getOrDefault(question.getId(), Set.of());
                if (!selected.isEmpty()) {
                    answeredCount++;
                }
                if (!correct.isEmpty() && selected.equals(correct)) {
                    correctCount++;
                }
            }
            BigDecimal accuracy = submittedCount == 0
                    ? null
                    : BigDecimal.valueOf(correctCount)
                            .divide(BigDecimal.valueOf(submittedCount), 4, RoundingMode.HALF_UP);
            questionStats.add(new QuestionStatsResponse(
                    question.getId(),
                    question.getSortOrder(),
                    question.getStem(),
                    money(question.getScore()),
                    answeredCount,
                    correctCount,
                    accuracy));
        }

        return new ExamStatsResponse(
                examId,
                exam.getPassScore(),
                attempts.size(),
                submittedCount,
                attempts.size() - submittedCount,
                averageScore,
                money(highestScore),
                money(lowestScore),
                passRate,
                distribution,
                questionStats);
    }

    private Exam requireVisibleOwnedExam(Long examId, Long ownerId) {
        Exam exam = examRepository.findByIdAndOwnerId(examId, ownerId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "考试不存在"));
        if (exam.getStatus() != ExamStatus.PUBLISHED && exam.getStatus() != ExamStatus.WITHDRAWN) {
            throw new ApiException(HttpStatus.CONFLICT, "EXAM_NOT_PUBLISHED", "考试尚未发布");
        }
        return exam;
    }

    private Map<Long, Map<Long, Set<Long>>> selectionsByAttempt(List<ExamAttempt> submitted) {
        Map<Long, Map<Long, Set<Long>>> selections = new HashMap<>();
        if (submitted.isEmpty()) {
            return selections;
        }
        List<Long> attemptIds = submitted.stream().map(ExamAttempt::getId).toList();
        for (AttemptAnswerOption row : answerOptionRepository.findByAttemptIdIn(attemptIds)) {
            selections.computeIfAbsent(row.getAttemptId(), key -> new HashMap<>())
                    .computeIfAbsent(row.getExamQuestionId(), key -> new HashSet<>())
                    .add(row.getOptionId());
        }
        return selections;
    }

    private int bucketIndex(BigDecimal score, BigDecimal maxScore) {
        if (maxScore == null || maxScore.signum() <= 0) {
            return 0;
        }
        BigDecimal percent = score.multiply(BigDecimal.valueOf(100))
                .divide(maxScore, 4, RoundingMode.HALF_UP);
        if (percent.compareTo(BigDecimal.valueOf(60)) < 0) {
            return 0;
        }
        if (percent.compareTo(BigDecimal.valueOf(70)) < 0) {
            return 1;
        }
        if (percent.compareTo(BigDecimal.valueOf(80)) < 0) {
            return 2;
        }
        if (percent.compareTo(BigDecimal.valueOf(90)) < 0) {
            return 3;
        }
        return 4;
    }

    private List<ExamQuestionOption> sortedOptions(ExamQuestion question) {
        return question.getOptions().stream()
                .sorted(Comparator.comparingInt(ExamQuestionOption::getSortOrder))
                .toList();
    }

    private static BigDecimal money(BigDecimal value) {
        return value == null ? null : value.setScale(2, RoundingMode.UNNECESSARY);
    }
}
