package com.liangxuecai.examsystem.auth;

import com.liangxuecai.examsystem.user.AccountRules;
import com.liangxuecai.examsystem.user.AppUserRepository;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

@Service
public class AppUserDetailsService implements UserDetailsService {

    private final AppUserRepository userRepository;

    public AppUserDetailsService(AppUserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Override
    public UserDetails loadUserByUsername(String username) throws UsernameNotFoundException {
        String normalized = AccountRules.normalizeUsername(username);
        if (normalized == null || normalized.isBlank()) {
            throw new UsernameNotFoundException("User not found");
        }
        return userRepository.findByUsername(normalized)
                .map(AppUserPrincipal::from)
                .orElseThrow(() -> new UsernameNotFoundException("User not found"));
    }
}
