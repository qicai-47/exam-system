package com.liangxuecai.examsystem.exam;

import com.liangxuecai.examsystem.auth.AppUserPrincipal;
import com.liangxuecai.examsystem.common.PageResponse;
import com.liangxuecai.examsystem.common.Paging;
import com.liangxuecai.examsystem.exam.dto.AddExamQuestionRequest;
import com.liangxuecai.examsystem.exam.dto.ExamDetailResponse;
import com.liangxuecai.examsystem.exam.dto.ExamQuestionResponse;
import com.liangxuecai.examsystem.exam.dto.ExamRequest;
import com.liangxuecai.examsystem.exam.dto.ExamSummaryResponse;
import com.liangxuecai.examsystem.exam.dto.ReorderExamQuestionsRequest;
import com.liangxuecai.examsystem.exam.dto.UpdateExamQuestionScoreRequest;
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
@RequestMapping("/api/exams")
public class ExamController {

    private final ExamService examService;

    public ExamController(ExamService examService) {
        this.examService = examService;
    }

    @GetMapping
    public PageResponse<ExamSummaryResponse> list(
            @RequestParam(required = false) ExamStatus status,
            @RequestParam(required = false) String keyword,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @AuthenticationPrincipal AppUserPrincipal actor) {
        Paging.validate(page, size);
        return examService.listExams(status, keyword, page, size, actor.id());
    }

    @PostMapping
    public ResponseEntity<ExamDetailResponse> create(@Valid @RequestBody ExamRequest request,
                                                     @AuthenticationPrincipal AppUserPrincipal actor) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(examService.createExam(request, actor.id()));
    }

    @GetMapping("/{id}")
    public ExamDetailResponse get(@PathVariable Long id,
                                  @AuthenticationPrincipal AppUserPrincipal actor) {
        return examService.getExam(id, actor.id());
    }

    @PutMapping("/{id}")
    public ExamDetailResponse update(@PathVariable Long id,
                                     @Valid @RequestBody ExamRequest request,
                                     @AuthenticationPrincipal AppUserPrincipal actor) {
        return examService.updateExam(id, request, actor.id());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id,
                                       @AuthenticationPrincipal AppUserPrincipal actor) {
        examService.deleteExam(id, actor.id());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/questions")
    public ResponseEntity<ExamQuestionResponse> addQuestion(
            @PathVariable Long id,
            @Valid @RequestBody AddExamQuestionRequest request,
            @AuthenticationPrincipal AppUserPrincipal actor) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(examService.addQuestion(id, request, actor.id()));
    }

    @PutMapping("/{id}/questions/order")
    public ResponseEntity<Void> reorderQuestions(
            @PathVariable Long id,
            @Valid @RequestBody ReorderExamQuestionsRequest request,
            @AuthenticationPrincipal AppUserPrincipal actor) {
        examService.reorderQuestions(id, request, actor.id());
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/{id}/questions/{examQuestionId}")
    public ExamQuestionResponse updateQuestionScore(
            @PathVariable Long id,
            @PathVariable Long examQuestionId,
            @Valid @RequestBody UpdateExamQuestionScoreRequest request,
            @AuthenticationPrincipal AppUserPrincipal actor) {
        return examService.updateQuestionScore(id, examQuestionId, request, actor.id());
    }

    @DeleteMapping("/{id}/questions/{examQuestionId}")
    public ResponseEntity<Void> removeQuestion(
            @PathVariable Long id,
            @PathVariable Long examQuestionId,
            @AuthenticationPrincipal AppUserPrincipal actor) {
        examService.removeQuestion(id, examQuestionId, actor.id());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/publish")
    public ExamDetailResponse publish(@PathVariable Long id,
                                      @AuthenticationPrincipal AppUserPrincipal actor) {
        return examService.publishExam(id, actor.id());
    }

    @PostMapping("/{id}/withdraw")
    public ExamDetailResponse withdraw(@PathVariable Long id,
                                       @AuthenticationPrincipal AppUserPrincipal actor) {
        return examService.withdrawExam(id, actor.id());
    }
}
