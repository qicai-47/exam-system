package com.liangxuecai.examsystem.exam;

import java.time.Instant;

public final class ExamPhases {

    private ExamPhases() {
    }

    public static ExamPhase phaseOf(Exam exam, Instant now) {
        if (exam.getStatus() == ExamStatus.DRAFT) {
            return ExamPhase.DRAFT;
        }
        if (exam.getStatus() == ExamStatus.WITHDRAWN) {
            return ExamPhase.WITHDRAWN;
        }
        if (now.isBefore(exam.getStartAt())) {
            return ExamPhase.SCHEDULED;
        }
        if (now.isBefore(exam.getEndAt())) {
            return ExamPhase.ONGOING;
        }
        return ExamPhase.ENDED;
    }
}
