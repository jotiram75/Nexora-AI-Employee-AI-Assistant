package com.company.chatbot;

import com.company.chatbot.security.JwtService;
import com.company.chatbot.service.TokenEncryptionService;
import io.jsonwebtoken.Claims;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class PlatformCoreTests {

    @Test
    void aesGcmTokenEncryptionRoundTrip() {
        TokenEncryptionService svc = new TokenEncryptionService("MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=");
        String secret = "ya29.a0AfH6SMBxTestRefreshToken";
        String encrypted = svc.encrypt(secret);
        assertNotNull(encrypted);
        assertTrue(encrypted.startsWith("v1:"));
        assertNotEquals(secret, encrypted);
        assertEquals(secret, svc.decrypt(encrypted));
    }

    @Test
    void jwtGenerateAndValidate() {
        JwtService jwtService = new JwtService("test-jwt-secret-key-at-least-32-bytes-long", 60000, 120000);
        String token = jwtService.generateAccessToken(42L, "alice", "ADMIN");
        assertTrue(jwtService.isValid(token));
        Claims claims = jwtService.parseToken(token);
        assertEquals("42", claims.getSubject());
        assertEquals("alice", claims.get("username", String.class));
        assertEquals("ADMIN", claims.get("role", String.class));
    }
}
