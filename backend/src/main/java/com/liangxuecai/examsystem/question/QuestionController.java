package com.liangxuecai.examsystem.question;

import com.liangxuecai.examsystem.auth.AppUserPrincipal;
import com.liangxuecai.examsystem.common.PageResponse;
import com.liangxuecai.examsystem.common.Paging;
import com.liangxuecai.examsystem.question.dto.QuestionRequest;
import com.liangxuecai.examsystem.question.dto.QuestionResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/questions")
public class QuestionController {

    private final QuestionService questionService;

    public QuestionController(QuestionService questionService) {
        this.questionService = questionService;
    }

    @GetMapping
    public PageResponse<QuestionResponse> list(
            @RequestParam(required = false) QuestionType type,
            @RequestParam(required = false) String keyword,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @AuthenticationPrincipal AppUserPrincipal actor) {
        Paging.validate(page, size);
        return questionService.listQuestions(type, keyword, page, size, actor.id());
    }

    @PostMapping
    public ResponseEntity<QuestionResponse> create(@Valid @RequestBody QuestionRequest request,
                                                   @AuthenticationPrincipal AppUserPrincipal actor) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(questionService.createQuestion(request, actor.id()));
    }

    @GetMapping("/{id}")
    public QuestionResponse get(@PathVariable Long id,
                                @AuthenticationPrincipal AppUserPrincipal actor) {
        return questionService.getQuestion(id, actor.id());
    }

    @PutMapping("/{id}")
    public QuestionResponse update(@PathVariable Long id,
                                   @Valid @RequestBody QuestionRequest request,
                                   @AuthenticationPrincipal AppUserPrincipal actor) {
        return questionService.updateQuestion(id, request, actor.id());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id,
                                       @AuthenticationPrincipal AppUserPrincipal actor) {
        questionService.deleteQuestion(id, actor.id());
        return ResponseEntity.noContent().build();
    }
}
