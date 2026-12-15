package com.liangxuecai.examsystem;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.jayway.jsonpath.JsonPath;
import com.liangxuecai.examsystem.config.AdminProperties;
import com.liangxuecai.examsystem.user.AccountRules;
import com.liangxuecai.examsystem.user.AppUser;
import com.liangxuecai.examsystem.user.AppUserRepository;
import com.liangxuecai.examsystem.user.UserRole;
import jakarta.servlet.http.Cookie;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/**
 * Shared helpers for integration tests. Tests exercise the real CSRF filter,
 * login endpoint and session cookie flow instead of bypassing them.
 */
abstract class ApiTestSupport {

    @Autowired
    protected MockMvc mockMvc;

    @Autowired
    protected ObjectMapper objectMapper;

    @Autowired
    protected AppUserRepository userRepository;

    @Autowired
    protected PasswordEncoder passwordEncoder;

    @Autowired
    protected AdminProperties adminProperties;

    protected AppUser createUser(String username, String password, UserRole role, boolean enabled) {
        return createUser(username, username, password, role, enabled);
    }

    protected AppUser createUser(String username, String displayName, String password,
                                 UserRole role, boolean enabled) {
        return userRepository.saveAndFlush(new AppUser(
                AccountRules.normalizeUsername(username),
                passwordEncoder.encode(password),
                displayName,
                role,
                enabled));
    }

    protected AppUser seededAdmin() {
        return userRepository.findByUsername(AccountRules.normalizeUsername(adminProperties.username()))
                .orElseThrow();
    }

    protected CsrfPair fetchCsrf() throws Exception {
        MvcResult result = mockMvc.perform(get("/api/auth/csrf"))
                .andExpect(status().isOk())
                .andReturn();
        String body = result.getResponse().getContentAsString();
        String token = JsonPath.read(body, "$.token");
        String headerName = JsonPath.read(body, "$.headerName");
        Cookie cookie = result.getResponse().getCookie("XSRF-TOKEN");
        assertThat(cookie).as("XSRF-TOKEN cookie").isNotNull();
        return new CsrfPair(token, headerName, cookie);
    }

    protected MockHttpServletRequestBuilder withCsrf(MockHttpServletRequestBuilder builder, CsrfPair csrf) {
        return builder.cookie(csrf.cookie()).header(csrf.headerName(), csrf.token());
    }

    protected String credentialsJson(String username, String password) throws Exception {
        return objectMapper.writeValueAsString(Map.of("username", username, "password", password));
    }

    protected LoginResult login(String username, String password) throws Exception {
        CsrfPair csrf = fetchCsrf();
        MvcResult result = mockMvc.perform(withCsrf(post("/api/auth/login"), csrf)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(credentialsJson(username, password)))
                .andExpect(status().isOk())
                .andReturn();
        MockHttpSession session = (MockHttpSession) result.getRequest().getSession(false);
        assertThat(session).as("login session").isNotNull();
        return new LoginResult(session);
    }

    protected LoginResult loginAsSeededAdmin() throws Exception {
        return login(adminProperties.username(), adminProperties.password());
    }

    protected ResultActions sendJson(MockHttpSession session, HttpMethod method, String path,
                                     String json, CsrfPair csrf) throws Exception {
        return mockMvc.perform(withCsrf(request(method, path), csrf)
                .session(session)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json));
    }

    protected ResultActions send(MockHttpSession session, HttpMethod method, String path,
                                 CsrfPair csrf) throws Exception {
        return mockMvc.perform(withCsrf(request(method, path), csrf).session(session));
    }

    protected ResultActions getAs(MockHttpSession session, String path) throws Exception {
        return mockMvc.perform(get(path).session(session));
    }

    protected record CsrfPair(String token, String headerName, Cookie cookie) {
    }

    protected record LoginResult(MockHttpSession session) {
    }
}
