package com.liangxuecai.examsystem.attempt;

import com.liangxuecai.examsystem.attempt.dto.ExamStatsResponse;
import com.liangxuecai.examsystem.attempt.dto.TeacherAttemptResponse;
import com.liangxuecai.examsystem.auth.AppUserPrincipal;
import com.liangxuecai.examsystem.common.PageResponse;
import com.liangxuecai.examsystem.common.Paging;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/exams")
public class TeacherResultController {

    private final TeacherResultService teacherResultService;

    public TeacherResultController(TeacherResultService teacherResultService) {
        this.teacherResultService = teacherResultService;
    }

    @GetMapping("/{examId}/attempts")
    public PageResponse<TeacherAttemptResponse> attempts(
            @PathVariable Long examId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @AuthenticationPrincipal AppUserPrincipal actor) {
        Paging.validate(page, size);
        return teacherResultService.listAttempts(examId, actor.id(), page, size);
    }

    @GetMapping("/{examId}/stats")
    public ExamStatsResponse stats(
            @PathVariable Long examId,
            @AuthenticationPrincipal AppUserPrincipal actor) {
        return teacherResultService.getStats(examId, actor.id());
    }
}
