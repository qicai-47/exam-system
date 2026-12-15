package com.liangxuecai.examsystem.attempt;

import com.liangxuecai.examsystem.attempt.dto.StudentExamResponse;
import com.liangxuecai.examsystem.auth.AppUserPrincipal;
import com.liangxuecai.examsystem.common.PageResponse;
import com.liangxuecai.examsystem.common.Paging;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/student/exams")
public class StudentExamController {

    private final StudentExamService studentExamService;

    public StudentExamController(StudentExamService studentExamService) {
        this.studentExamService = studentExamService;
    }

    @GetMapping
    public PageResponse<StudentExamResponse> list(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @AuthenticationPrincipal AppUserPrincipal actor) {
        Paging.validate(page, size);
        return studentExamService.listPublishedExams(actor.id(), page, size);
    }
}
