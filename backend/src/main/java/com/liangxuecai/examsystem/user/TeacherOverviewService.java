package com.liangxuecai.examsystem.user;

import com.liangxuecai.examsystem.user.dto.TeacherOverviewResponse;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class TeacherOverviewService {

    private final AppUserRepository userRepository;

    public TeacherOverviewService(AppUserRepository userRepository) {
        this.userRepository = userRepository;
    }

    public TeacherOverviewResponse getOverview() {
        return new TeacherOverviewResponse(
                userRepository.countByRoleAndEnabledTrue(UserRole.STUDENT));
    }
}
