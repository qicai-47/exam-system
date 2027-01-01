package com.liangxuecai.examsystem.exam;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import com.liangxuecai.examsystem.common.ApiException;
import com.liangxuecai.examsystem.common.FieldViolation;
import com.liangxuecai.examsystem.common.PageResponse;
import com.liangxuecai.examsystem.exam.dto.AddExamQuestionRequest;
import com.liangxuecai.examsystem.exam.dto.ExamDetailResponse;
import com.liangxuecai.examsystem.exam.dto.ExamQuestionOptionResponse;
import com.liangxuecai.examsystem.exam.dto.ExamQuestionResponse;
import com.liangxuecai.examsystem.exam.dto.ExamQuestionStats;
import com.liangxuecai.examsystem.exam.dto.ExamRequest;
import com.liangxuecai.examsystem.exam.dto.ExamSummaryResponse;
import com.liangxuecai.examsystem.exam.dto.ReorderExamQuestionsRequest;
import com.liangxuecai.examsystem.exam.dto.UpdateExamQuestionScoreRequest;
import com.liangxuecai.examsystem.question.Question;
import com.liangxuecai.examsystem.question.QuestionOption;
import com.liangxuecai.examsystem.question.QuestionRepository;
import jakarta.persistence.criteria.Predicate;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class ExamService {

    private final ExamRepository examRepository;
    private final ExamQuestionRepository examQuestionRepository;
    private final QuestionRepository questionRepository;
    private final Clock clock;

    public ExamService(ExamRepository examRepository,
                       ExamQuestionRepository examQuestionRepository,
                       QuestionRepository questionRepository,
                       Clock clock) {
        this.examRepository = examRepository;
        this.examQuestionRepository = examQuestionRepository;
        this.questionRepository = questionRepository;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public PageResponse<ExamSummaryResponse> listExams(ExamStatus status, String keyword,
                                                      int page, int size, Long ownerId) {
        PageRequest pageable = PageRequest.of(
                page,
                size,
                Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id")));
        Page<Exam> exams = examRepository.findAll(specification(ownerId, status, keyword), pageable);
        List<Long> examIds = exams.getContent().stream().map(Exam::getId).toList();
        Map<Long, ExamQuestionStats> statsByExam = examIds.isEmpty()
                ? Map.of()
                : examQuestionRepository.summarizeByExamIds(examIds).stream()
                        .collect(Collectors.toMap(ExamQuestionStats::examId, Function.identity()));
        List<ExamSummaryResponse> items = exams.getContent().stream()
                .map(exam -> toSummary(exam, statsByExam.get(exam.getId())))
                .toList();
        return new PageResponse<>(items, page, size, exams.getTotalElements());
    }

    @Transactional(readOnly = true)
    public ExamDetailResponse getExam(Long id, Long ownerId) {
        return toDetail(findOwnedExam(id, ownerId));
    }

    public ExamDetailResponse createExam(ExamRequest request, Long ownerId) {
        validateMetadata(request);
        Exam exam = new Exam(
                ownerId,
                normalizeTitle(request.title()),
                normalizeDescription(request.description()),
                request.durationMinutes(),
                request.startAt(),
                request.endAt(),
                money(request.passScore()));
        return toDetail(examRepository.saveAndFlush(exam));
    }

    public ExamDetailResponse updateExam(Long id, ExamRequest request, Long ownerId) {
        Exam exam = findOwnedExamForUpdate(id, ownerId);
        requireDraft(exam);
        validateMetadata(request);
        exam.setTitle(normalizeTitle(request.title()));
        exam.setDescription(normalizeDescription(request.description()));
        exam.setDurationMinutes(request.durationMinutes());
        exam.setStartAt(request.startAt());
        exam.setEndAt(request.endAt());
        exam.setPassScore(money(request.passScore()));
        return toDetail(examRepository.saveAndFlush(exam));
    }

    public void deleteExam(Long id, Long ownerId) {
        Exam exam = findOwnedExamForUpdate(id, ownerId);
        requireDraft(exam);
        examRepository.delete(exam);
    }

    public ExamQuestionResponse addQuestion(Long examId, AddExamQuestionRequest request, Long ownerId) {
        Exam exam = findOwnedExamForUpdate(examId, ownerId);
        requireDraft(exam);
        Question question = questionRepository.findByIdAndOwnerId(request.questionId(), ownerId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "题目不存在"));
        if (examQuestionRepository.existsByExamIdAndSourceQuestionId(examId, question.getId())) {
            throw duplicateQuestion();
        }

        List<ExamQuestion> current = examQuestionRepository.findByExamIdOrderBySortOrderAsc(examId);
        int nextOrder = current.isEmpty() ? 1 : current.get(current.size() - 1).getSortOrder() + 1;
        ExamQuestion paperQuestion = new ExamQuestion(
                examId,
                question.getId(),
                question.getType(),
                question.getStem(),
                question.getExplanation(),
                requireScore(request.score()),
                nextOrder);
        question.getOptions().stream()
                .sorted(Comparator.comparingInt(QuestionOption::getSortOrder))
                .forEach(option -> paperQuestion.getOptions().add(new ExamQuestionOption(
                        option.getOptionKey(),
                        option.getContent(),
                        option.isCorrect(),
                        option.getSortOrder())));
        try {
            return toQuestionResponse(examQuestionRepository.saveAndFlush(paperQuestion));
        } catch (DataIntegrityViolationException ex) {
            throw duplicateQuestion();
        }
    }

    public ExamQuestionResponse updateQuestionScore(Long examId, Long examQuestionId,
                                                     UpdateExamQuestionScoreRequest request, Long ownerId) {
        Exam exam = findOwnedExamForUpdate(examId, ownerId);
        requireDraft(exam);
        ExamQuestion paperQuestion = findPaperQuestion(examQuestionId, examId);
        paperQuestion.setScore(requireScore(request.score()));
        return toQuestionResponse(examQuestionRepository.saveAndFlush(paperQuestion));
    }

    public void reorderQuestions(Long examId, ReorderExamQuestionsRequest request, Long ownerId) {
        Exam exam = findOwnedExamForUpdate(examId, ownerId);
        requireDraft(exam);
        List<Long> requestedIds = request.examQuestionIds();
        List<ExamQuestion> questions = examQuestionRepository.findByExamIdOrderBySortOrderAsc(examId);
        if (requestedIds == null) {
            throw validation("examQuestionIds", "题目顺序不能为空");
        }
        Set<Long> currentIds = questions.stream().map(ExamQuestion::getId).collect(Collectors.toSet());
        Set<Long> requestedSet = new HashSet<>(requestedIds);
        if (requestedIds.size() != questions.size()
                || requestedSet.size() != requestedIds.size()
                || !currentIds.containsAll(requestedIds)) {
            throw validation("examQuestionIds", "必须提供试卷中全部题目的一个排列");
        }
        if (questions.isEmpty()) {
            return;
        }

        Map<Long, ExamQuestion> byId = questions.stream()
                .collect(Collectors.toMap(ExamQuestion::getId, Function.identity()));
        // Move every row to a temporary high range first so swapped positions cannot
        // collide with the UNIQUE(exam_id, sort_order) constraint.
        int temporaryBase = questions.stream()
                .mapToInt(ExamQuestion::getSortOrder)
                .max()
                .orElse(0) + questions.size() + 1;
        for (int index = 0; index < questions.size(); index++) {
            questions.get(index).setSortOrder(temporaryBase + index);
        }
        examQuestionRepository.saveAllAndFlush(questions);
        for (int index = 0; index < requestedIds.size(); index++) {
            byId.get(requestedIds.get(index)).setSortOrder(index + 1);
        }
        examQuestionRepository.saveAllAndFlush(questions);
    }

    public void removeQuestion(Long examId, Long examQuestionId, Long ownerId) {
        Exam exam = findOwnedExamForUpdate(examId, ownerId);
        requireDraft(exam);
        examQuestionRepository.delete(findPaperQuestion(examQuestionId, examId));
    }

    public ExamDetailResponse publishExam(Long id, Long ownerId) {
        Exam exam = findOwnedExamForUpdate(id, ownerId);
        if (exam.getStatus() == ExamStatus.PUBLISHED) {
            throw new ApiException(HttpStatus.CONFLICT, "EXAM_ALREADY_PUBLISHED", "考试已发布，无需重复发布");
        }
        if (exam.getStatus() == ExamStatus.WITHDRAWN) {
            // Republishing only restores visibility: the paper was frozen on first publish and
            // the time window has not changed, so an exam that has already ended can be restored
            // as well. The original publish timestamp is kept.
            exam.setStatus(ExamStatus.PUBLISHED);
            return toDetail(examRepository.saveAndFlush(exam));
        }
        List<ExamQuestion> questions = examQuestionRepository.findByExamIdOrderBySortOrderAsc(id);
        if (questions.isEmpty()) {
            throw new ApiException(HttpStatus.CONFLICT, "EXAM_EMPTY", "试卷至少需要 1 道题");
        }
        validatePaper(questions);

        Instant now = Instant.now(clock);
        if (!exam.getEndAt().isAfter(now)) {
            throw validation("endAt", "结束时间必须晚于当前时间");
        }
        BigDecimal totalScore = totalScore(questions);
        if (exam.getPassScore() != null && exam.getPassScore().compareTo(totalScore) > 0) {
            throw validation("passScore", "及格分不能超过试卷总分");
        }

        exam.setStatus(ExamStatus.PUBLISHED);
        exam.setPublishedAt(now);
        return toDetail(examRepository.saveAndFlush(exam));
    }

    public ExamDetailResponse withdrawExam(Long id, Long ownerId) {
        Exam exam = findOwnedExamForUpdate(id, ownerId);
        if (exam.getStatus() != ExamStatus.PUBLISHED) {
            throw new ApiException(HttpStatus.CONFLICT, "EXAM_NOT_PUBLISHED", "考试尚未发布，不能撤回");
        }
        exam.setStatus(ExamStatus.WITHDRAWN);
        return toDetail(examRepository.saveAndFlush(exam));
    }

    private Exam findOwnedExam(Long id, Long ownerId) {
        return examRepository.findByIdAndOwnerId(id, ownerId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "考试不存在"));
    }

    private Exam findOwnedExamForUpdate(Long id, Long ownerId) {
        return examRepository.findByIdAndOwnerIdForUpdate(id, ownerId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "考试不存在"));
    }

    private ExamQuestion findPaperQuestion(Long examQuestionId, Long examId) {
        return examQuestionRepository.findByIdAndExamId(examQuestionId, examId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "试卷题目不存在"));
    }

    private void requireDraft(Exam exam) {
        if (exam.getStatus() != ExamStatus.DRAFT) {
            throw new ApiException(HttpStatus.CONFLICT, "EXAM_NOT_DRAFT", "考试已发布，不能再修改");
        }
    }

    private void validateMetadata(ExamRequest request) {
        normalizeTitle(request.title());
        normalizeDescription(request.description());
        if (request.durationMinutes() == null || request.durationMinutes() < 1 || request.durationMinutes() > 600) {
            throw validation("durationMinutes", "考试时长必须在 1 到 600 分钟之间");
        }
        if (request.startAt() == null) {
            throw validation("startAt", "开始时间不能为空");
        }
        if (request.endAt() == null) {
            throw validation("endAt", "结束时间不能为空");
        }
        if (!request.endAt().isAfter(request.startAt())) {
            throw validation("endAt", "结束时间必须晚于开始时间");
        }
        if (request.passScore() != null && request.passScore().signum() < 0) {
            throw validation("passScore", "及格分不能小于 0");
        }
    }

    private void validatePaper(List<ExamQuestion> questions) {
        for (ExamQuestion question : questions) {
            List<ExamQuestionOption> options = question.getOptions();
            long correctCount = options.stream().filter(ExamQuestionOption::isCorrect).count();
            boolean valid = options.size() >= 2 && options.size() <= 8
                    && switch (question.getType()) {
                        case SINGLE_CHOICE -> correctCount == 1;
                        case MULTIPLE_CHOICE -> correctCount >= 1;
                        case TRUE_FALSE -> options.size() == 2 && correctCount == 1;
                    };
            if (!valid) {
                throw validation("questions", "试卷中存在不完整的题目");
            }
        }
    }

    private ExamDetailResponse toDetail(Exam exam) {
        List<ExamQuestion> questions = examQuestionRepository.findByExamIdOrderBySortOrderAsc(exam.getId());
        List<ExamQuestionResponse> questionResponses = questions.stream()
                .map(this::toQuestionResponse)
                .toList();
        return new ExamDetailResponse(
                exam.getId(),
                exam.getTitle(),
                exam.getDescription(),
                exam.getDurationMinutes(),
                exam.getStartAt(),
                exam.getEndAt(),
                exam.getPassScore(),
                exam.getStatus(),
                phaseOf(exam),
                exam.getPublishedAt(),
                questions.size(),
                totalScore(questions),
                questionResponses,
                exam.getCreatedAt(),
                exam.getUpdatedAt());
    }

    private ExamSummaryResponse toSummary(Exam exam, ExamQuestionStats stats) {
        long questionCount = stats == null ? 0 : stats.questionCount();
        BigDecimal totalScore = stats == null ? money(BigDecimal.ZERO) : money(stats.totalScore());
        return new ExamSummaryResponse(
                exam.getId(),
                exam.getTitle(),
                exam.getDescription(),
                exam.getDurationMinutes(),
                exam.getStartAt(),
                exam.getEndAt(),
                exam.getPassScore(),
                exam.getStatus(),
                phaseOf(exam),
                exam.getPublishedAt(),
                Math.toIntExact(questionCount),
                totalScore,
                exam.getCreatedAt(),
                exam.getUpdatedAt());
    }

    private ExamQuestionResponse toQuestionResponse(ExamQuestion question) {
        List<ExamQuestionOptionResponse> options = question.getOptions().stream()
                .sorted(Comparator.comparingInt(ExamQuestionOption::getSortOrder))
                .map(option -> new ExamQuestionOptionResponse(
                        option.getId(),
                        option.getOptionKey(),
                        option.getContent(),
                        option.isCorrect(),
                        option.getSortOrder()))
                .toList();
        return new ExamQuestionResponse(
                question.getId(),
                question.getSourceQuestionId(),
                question.getType(),
                question.getStem(),
                question.getExplanation(),
                money(question.getScore()),
                question.getSortOrder(),
                options);
    }

    private ExamPhase phaseOf(Exam exam) {
        return ExamPhases.phaseOf(exam, Instant.now(clock));
    }

    private Specification<Exam> specification(Long ownerId, ExamStatus status, String keyword) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("ownerId"), ownerId));
            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }
            if (keyword != null && !keyword.isBlank()) {
                String escaped = keyword.trim().toLowerCase(Locale.ROOT)
                        .replace("\\", "\\\\")
                        .replace("%", "\\%")
                        .replace("_", "\\_");
                predicates.add(cb.like(
                        cb.lower(root.<String>get("title")),
                        "%" + escaped + "%",
                        '\\'));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    private static String normalizeTitle(String raw) {
        String title = raw == null ? "" : raw.trim();
        if (title.isEmpty() || title.length() > 200) {
            throw validation("title", "考试标题不能为空且不能超过 200 个字符");
        }
        return title;
    }

    private static String normalizeDescription(String raw) {
        if (raw == null) {
            return null;
        }
        String description = raw.trim();
        if (description.length() > 2000) {
            throw validation("description", "考试说明不能超过 2000 个字符");
        }
        return description.isEmpty() ? null : description;
    }

    private static BigDecimal requireScore(BigDecimal score) {
        if (score == null || score.signum() <= 0) {
            throw validation("score", "分值必须大于 0");
        }
        return money(score);
    }

    private static BigDecimal money(BigDecimal value) {
        return value == null ? null : value.setScale(2, RoundingMode.UNNECESSARY);
    }

    private static BigDecimal totalScore(List<ExamQuestion> questions) {
        return money(questions.stream().map(ExamQuestion::getScore).reduce(BigDecimal.ZERO, BigDecimal::add));
    }

    private static ApiException duplicateQuestion() {
        return new ApiException(HttpStatus.CONFLICT, "DUPLICATE_QUESTION", "该题目已加入本试卷");
    }

    private static ApiException validation(String field, String message) {
        return new ApiException(
                HttpStatus.BAD_REQUEST,
                "VALIDATION_FAILED",
                "请求参数校验失败",
                List.of(new FieldViolation(field, message)));
    }
}
