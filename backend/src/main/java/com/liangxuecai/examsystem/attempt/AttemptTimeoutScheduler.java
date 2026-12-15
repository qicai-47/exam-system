package com.liangxuecai.examsystem.attempt;

import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Settles attempts whose deadline has passed even when the student never comes
 * back. The same settlement path is also invoked lazily on reads and writes.
 */
@Component
public class AttemptTimeoutScheduler {

    private static final Logger log = LoggerFactory.getLogger(AttemptTimeoutScheduler.class);
    private static final int BATCH_SIZE = 100;

    private final AttemptService attemptService;

    public AttemptTimeoutScheduler(AttemptService attemptService) {
        this.attemptService = attemptService;
    }

    @Scheduled(fixedDelayString = "${app.attempt.sweep-interval-ms:10000}")
    public void sweepOverdueAttempts() {
        List<Long> attemptIds = attemptService.findOverdueAttemptIds(BATCH_SIZE);
        for (Long attemptId : attemptIds) {
            try {
                attemptService.settleOverdueAttempt(attemptId);
            } catch (RuntimeException ex) {
                log.warn("Failed to settle overdue attempt {}", attemptId, ex);
            }
        }
    }
}
