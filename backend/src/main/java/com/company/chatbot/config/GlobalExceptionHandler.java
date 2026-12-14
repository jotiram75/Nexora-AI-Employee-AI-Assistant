package com.company.chatbot.config;

import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.LinkedHashMap;
import java.util.Map;

@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, Object>> handleBadRequest(IllegalArgumentException ex) {
        return errorResponse(HttpStatus.BAD_REQUEST, "BAD_REQUEST", ex.getMessage(), false, null);
    }

    @ExceptionHandler(IllegalStateException.class)
    public ResponseEntity<Map<String, Object>> handleConflict(IllegalStateException ex) {
        return errorResponse(HttpStatus.CONFLICT, "CONFLICT", ex.getMessage(), false, null);
    }

    public static ResponseEntity<Map<String, Object>> errorResponse(
            HttpStatus status,
            String code,
            String message,
            boolean retryable,
            Long retryAfterSec) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("code", code);
        body.put("message", message);
        body.put("requestId", MDC.get("requestId"));
        body.put("retryable", retryable);
        if (retryAfterSec != null) {
            body.put("retryAfterSec", retryAfterSec);
        }
        return ResponseEntity.status(status).body(body);
    }
}
