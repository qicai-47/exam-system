package com.liangxuecai.examsystem.auth;

public record CsrfTokenResponse(String token, String headerName) {
}
