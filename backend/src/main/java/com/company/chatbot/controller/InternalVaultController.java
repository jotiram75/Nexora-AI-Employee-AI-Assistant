package com.company.chatbot.controller;

import com.company.chatbot.service.TokenVaultService;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/internal/vault")
@RequiredArgsConstructor
public class InternalVaultController {

    private final TokenVaultService tokenVaultService;

    @Value("${app.vault.internal-secret:}")
    private String internalSecret;

    @GetMapping("/token")
    public ResponseEntity<?> getAccessToken(
            @RequestHeader(value = "X-Internal-Secret", required = false) String providedSecret,
            @RequestParam Long userId,
            @RequestParam String provider) {
        if (internalSecret == null || internalSecret.isBlank() || !internalSecret.equals(providedSecret)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Invalid internal secret"));
        }
        try {
            String token = tokenVaultService.getValidAccessToken(userId, provider);
            return ResponseEntity.ok(Map.of("access_token", token, "provider", provider));
        } catch (IllegalStateException e) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", e.getMessage()));
        }
    }
}
