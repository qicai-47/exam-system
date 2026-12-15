package com.liangxuecai.examsystem.attempt;

import com.liangxuecai.examsystem.attempt.dto.AttemptStartResponse;
import com.liangxuecai.examsystem.attempt.dto.AttemptStateResponse;
import com.liangxuecai.examsystem.attempt.dto.AttemptResultResponse;
import com.liangxuecai.examsystem.attempt.dto.SaveAnswerRequest;
import com.liangxuecai.examsystem.attempt.dto.SaveAnswerResponse;
import com.liangxuecai.examsystem.attempt.dto.SubmitAttemptRequest;
import com.liangxuecai.examsystem.attempt.dto.SubmitAttemptResponse;
import com.liangxuecai.examsystem.auth.AppUserPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class AttemptController {

    private final AttemptService attemptService;

    public AttemptController(AttemptService attemptService) {
        this.attemptService = attemptService;
    }

    @PostMapping("/api/exams/{examId}/attempts")
    public ResponseEntity<AttemptStartResponse> startAttempt(
            @PathVariable Long examId,
            @AuthenticationPrincipal AppUserPrincipal actor) {
        AttemptStartResult result = attemptService.startAttempt(examId, actor.id());
        return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK)
                .body(result.response());
    }

    @GetMapping("/api/attempts/{attemptId}")
    public AttemptStateResponse getAttempt(
            @PathVariable Long attemptId,
            @AuthenticationPrincipal AppUserPrincipal actor) {
        return attemptService.getAttemptState(attemptId, actor.id());
    }

    @PutMapping("/api/attempts/{attemptId}/answers/{examQuestionId}")
    public SaveAnswerResponse saveAnswer(
            @PathVariable Long attemptId,
            @PathVariable Long examQuestionId,
            @Valid @RequestBody SaveAnswerRequest request,
            @AuthenticationPrincipal AppUserPrincipal actor) {
        return attemptService.saveAnswer(attemptId, examQuestionId, request, actor.id());
    }

    @PostMapping("/api/attempts/{attemptId}/submit")
    public SubmitAttemptResponse submit(
            @PathVariable Long attemptId,
            // The service validates snapshots only when they would be applied.
            // An already-submitted or timed-out attempt must ignore the body.
            @RequestBody(required = false) SubmitAttemptRequest request,
            @AuthenticationPrincipal AppUserPrincipal actor) {
        return attemptService.submitAttempt(attemptId, request, actor.id());
    }

    @GetMapping("/api/attempts/{attemptId}/result")
    public AttemptResultResponse result(
            @PathVariable Long attemptId,
            @AuthenticationPrincipal AppUserPrincipal actor) {
        return attemptService.getAttemptResult(attemptId, actor.id());
    }
}
