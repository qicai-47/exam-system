package com.liangxuecai.examsystem.user;

import com.liangxuecai.examsystem.user.dto.TeacherOverviewResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/teacher")
public class TeacherOverviewController {

    private final TeacherOverviewService teacherOverviewService;

    public TeacherOverviewController(TeacherOverviewService teacherOverviewService) {
        this.teacherOverviewService = teacherOverviewService;
    }

    @GetMapping("/overview")
    public TeacherOverviewResponse overview() {
        return teacherOverviewService.getOverview();
    }
}
