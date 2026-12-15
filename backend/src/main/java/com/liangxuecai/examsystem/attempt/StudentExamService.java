package com.liangxuecai.examsystem.attempt;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

import com.liangxuecai.examsystem.attempt.dto.StudentAttemptSummary;
import com.liangxuecai.examsystem.attempt.dto.StudentExamResponse;
import com.liangxuecai.examsystem.common.PageResponse;
import com.liangxuecai.examsystem.exam.Exam;
import com.liangxuecai.examsystem.exam.ExamPhases;
import com.liangxuecai.examsystem.exam.ExamQuestionRepository;
import com.liangxuecai.examsystem.exam.ExamRepository;
import com.liangxuecai.examsystem.exam.ExamStatus;
import com.liangxuecai.examsystem.exam.dto.ExamQuestionStats;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class StudentExamService {

    private final ExamRepository examRepository;
    private final ExamQuestionRepository examQuestionRepository;
    private final ExamAttemptRepository examAttemptRepository;
    private final Clock clock;

    public StudentExamService(ExamRepository examRepository,
                              ExamQuestionRepository examQuestionRepository,
                              ExamAttemptRepository examAttemptRepository,
                              Clock clock) {
        this.examRepository = examRepository;
        this.examQuestionRepository = examQuestionRepository;
        this.examAttemptRepository = examAttemptRepository;
        this.clock = clock;
    }

    public PageResponse<StudentExamResponse> listPublishedExams(Long studentId, int page, int size) {
        PageRequest pageable = PageRequest.of(
                page,
                size,
                Sort.by(Sort.Order.desc("startAt"), Sort.Order.desc("id")));
        Specification<Exam> published = (root, query, cb) ->
                cb.equal(root.get("status"), ExamStatus.PUBLISHED);
        Page<Exam> exams = examRepository.findAll(published, pageable);

        List<Long> examIds = exams.getContent().stream().map(Exam::getId).toList();
        Map<Long, ExamQuestionStats> statsByExam = examIds.isEmpty()
                ? Map.of()
                : examQuestionRepository.summarizeByExamIds(examIds).stream()
                        .collect(Collectors.toMap(ExamQuestionStats::examId, Function.identity()));
        Map<Long, ExamAttempt> attemptsByExam = examIds.isEmpty()
                ? Map.of()
                : examAttemptRepository.findByStudentIdAndExamIdIn(studentId, examIds).stream()
                        .collect(Collectors.toMap(ExamAttempt::getExamId, Function.identity()));

        Instant now = Instant.now(clock);
        List<StudentExamResponse> items = exams.getContent().stream()
                .map(exam -> {
                    ExamQuestionStats stats = statsByExam.get(exam.getId());
                    ExamAttempt attempt = attemptsByExam.get(exam.getId());
                    return new StudentExamResponse(
                            exam.getId(),
                            exam.getTitle(),
                            exam.getDescription(),
                            exam.getDurationMinutes(),
                            exam.getStartAt(),
                            exam.getEndAt(),
                            exam.getPassScore(),
                            ExamPhases.phaseOf(exam, now),
                            stats == null ? 0 : Math.toIntExact(stats.questionCount()),
                            stats == null ? money(BigDecimal.ZERO) : money(stats.totalScore()),
                            attempt == null ? null : toAttemptSummary(attempt));
                })
                .toList();
        return new PageResponse<>(items, page, size, exams.getTotalElements());
    }

    private StudentAttemptSummary toAttemptSummary(ExamAttempt attempt) {
        return new StudentAttemptSummary(
                attempt.getId(),
                attempt.getStatus(),
                attempt.getDeadlineAt(),
                attempt.getSubmittedAt(),
                money(attempt.getScore()),
                money(attempt.getMaxScore()),
                attempt.getSubmitReason());
    }

    private static BigDecimal money(BigDecimal value) {
        return value == null ? null : value.setScale(2, RoundingMode.UNNECESSARY);
    }
}
