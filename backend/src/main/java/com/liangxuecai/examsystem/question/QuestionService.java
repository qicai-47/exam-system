package com.liangxuecai.examsystem.question;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

import com.liangxuecai.examsystem.common.ApiException;
import com.liangxuecai.examsystem.common.FieldViolation;
import com.liangxuecai.examsystem.common.PageResponse;
import com.liangxuecai.examsystem.question.dto.QuestionOptionRequest;
import com.liangxuecai.examsystem.question.dto.QuestionOptionResponse;
import com.liangxuecai.examsystem.question.dto.QuestionRequest;
import com.liangxuecai.examsystem.question.dto.QuestionResponse;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class QuestionService {

    private static final int MIN_OPTIONS = 2;
    private static final int MAX_OPTIONS = 8;

    private final QuestionRepository questionRepository;

    public QuestionService(QuestionRepository questionRepository) {
        this.questionRepository = questionRepository;
    }

    @Transactional(readOnly = true)
    public PageResponse<QuestionResponse> listQuestions(QuestionType type, String keyword,
                                                       int page, int size, Long ownerId) {
        PageRequest pageable = PageRequest.of(
                page,
                size,
                Sort.by(Sort.Order.desc("updatedAt"), Sort.Order.desc("id")));
        Page<Question> questions = questionRepository.findAll(specification(ownerId, type, keyword), pageable);
        List<QuestionResponse> items = questions.getContent().stream()
                .map(this::toResponse)
                .toList();
        return new PageResponse<>(items, page, size, questions.getTotalElements());
    }

    @Transactional(readOnly = true)
    public QuestionResponse getQuestion(Long id, Long ownerId) {
        return toResponse(findOwned(id, ownerId));
    }

    public QuestionResponse createQuestion(QuestionRequest request, Long ownerId) {
        validateQuestion(request);
        Question question = new Question(
                ownerId,
                request.type(),
                normalizeStem(request.stem()),
                normalizeExplanation(request.explanation()));
        question.getOptions().addAll(buildOptions(request));
        return toResponse(questionRepository.saveAndFlush(question));
    }

    public QuestionResponse updateQuestion(Long id, QuestionRequest request, Long ownerId) {
        validateQuestion(request);
        Question question = findOwned(id, ownerId);

        question.setType(request.type());
        question.setStem(normalizeStem(request.stem()));
        question.setExplanation(normalizeExplanation(request.explanation()));

        // Flush the removal first so the new options can reuse keys/sort orders without
        // violating the (question_id, option_key) and (question_id, sort_order) constraints.
        question.getOptions().clear();
        questionRepository.saveAndFlush(question);

        question.getOptions().addAll(buildOptions(request));
        question.setUpdatedAt(Instant.now());
        return toResponse(questionRepository.saveAndFlush(question));
    }

    public void deleteQuestion(Long id, Long ownerId) {
        questionRepository.delete(findOwned(id, ownerId));
    }

    private Question findOwned(Long id, Long ownerId) {
        return questionRepository.findByIdAndOwnerId(id, ownerId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "题目不存在"));
    }

    private void validateQuestion(QuestionRequest request) {
        if (request.type() == null) {
            throw validation("type", "题型不能为空");
        }
        if (request.options() == null || request.options().size() < MIN_OPTIONS
                || request.options().size() > MAX_OPTIONS) {
            throw validation("options", "选项数量必须在 2 到 8 个之间");
        }

        long correctCount = request.options().stream()
                .filter(option -> option != null && Boolean.TRUE.equals(option.isCorrect()))
                .count();

        switch (request.type()) {
            case SINGLE_CHOICE -> {
                if (correctCount != 1) {
                    throw validation("options", "单选题必须恰好有 1 个正确项");
                }
            }
            case MULTIPLE_CHOICE -> {
                if (correctCount < 1) {
                    throw validation("options", "多选题至少需要 1 个正确项");
                }
            }
            case TRUE_FALSE -> {
                if (request.options().size() != 2) {
                    throw validation("options", "判断题必须恰好有 2 个选项");
                }
                if (correctCount != 1) {
                    throw validation("options", "判断题必须恰好有 1 个正确项");
                }
            }
        }
    }

    private List<QuestionOption> buildOptions(QuestionRequest request) {
        List<QuestionOption> options = new ArrayList<>();
        for (int index = 0; index < request.options().size(); index++) {
            QuestionOptionRequest option = request.options().get(index);
            if (option == null) {
                throw validation("options[" + index + "]", "选项不能为空");
            }
            String content = option.content() == null ? "" : option.content().trim();
            if (content.isEmpty() || content.length() > 1000) {
                throw validation("options[" + index + "].content", "选项内容不能为空且不能超过 1000 个字符");
            }
            if (option.isCorrect() == null) {
                throw validation("options[" + index + "].isCorrect", "请指定选项是否正确");
            }
            options.add(new QuestionOption(
                    String.valueOf((char) ('A' + index)),
                    content,
                    option.isCorrect(),
                    index + 1));
        }
        return options;
    }

    private QuestionResponse toResponse(Question question) {
        List<QuestionOptionResponse> options = question.getOptions().stream()
                .sorted(Comparator.comparingInt(QuestionOption::getSortOrder))
                .map(option -> new QuestionOptionResponse(
                        option.getId(),
                        option.getOptionKey(),
                        option.getContent(),
                        option.isCorrect(),
                        option.getSortOrder()))
                .toList();
        return new QuestionResponse(
                question.getId(),
                question.getType(),
                question.getStem(),
                question.getExplanation(),
                options,
                question.getCreatedAt(),
                question.getUpdatedAt());
    }

    private Specification<Question> specification(Long ownerId, QuestionType type, String keyword) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("ownerId"), ownerId));
            if (type != null) {
                predicates.add(cb.equal(root.get("type"), type));
            }
            if (keyword != null && !keyword.isBlank()) {
                String escaped = keyword.trim().toLowerCase(Locale.ROOT)
                        .replace("\\", "\\\\")
                        .replace("%", "\\%")
                        .replace("_", "\\_");
                predicates.add(cb.like(
                        cb.lower(root.<String>get("stem")),
                        "%" + escaped + "%",
                        '\\'));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    private static String normalizeStem(String raw) {
        String stem = raw == null ? "" : raw.trim();
        if (stem.isEmpty() || stem.length() > 2000) {
            throw validation("stem", "题干不能为空且不能超过 2000 个字符");
        }
        return stem;
    }

    private static String normalizeExplanation(String raw) {
        if (raw == null) {
            return null;
        }
        String explanation = raw.trim();
        if (explanation.length() > 2000) {
            throw validation("explanation", "解析不能超过 2000 个字符");
        }
        return explanation.isEmpty() ? null : explanation;
    }

    private static ApiException validation(String field, String message) {
        return new ApiException(
                HttpStatus.BAD_REQUEST,
                "VALIDATION_FAILED",
                "请求参数校验失败",
                List.of(new FieldViolation(field, message)));
    }
}
