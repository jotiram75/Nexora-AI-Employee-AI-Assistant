package com.company.chatbot.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Cipher;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;

@Service
@Slf4j
public class TokenEncryptionService {

    private static final String PREFIX = "v1:";
    private static final int GCM_IV_LENGTH = 12;
    private static final int GCM_TAG_LENGTH = 128;
    private final SecretKey secretKey;
    private final SecureRandom secureRandom = new SecureRandom();

    public TokenEncryptionService(@Value("${app.vault.encryption-key:}") String rawKey) {
        this.secretKey = deriveKey(rawKey);
    }

    private SecretKey deriveKey(String rawKey) {
        try {
            if (rawKey != null && !rawKey.isBlank()) {
                try {
                    byte[] decoded = Base64.getDecoder().decode(rawKey.trim());
                    if (decoded.length == 32) {
                        return new SecretKeySpec(decoded, "AES");
                    }
                } catch (IllegalArgumentException ignored) {
                    // Not base64; derive 256-bit key via SHA-256
                }
                MessageDigest digest = MessageDigest.getInstance("SHA-256");
                byte[] hash = digest.digest(rawKey.getBytes(StandardCharsets.UTF_8));
                return new SecretKeySpec(hash, "AES");
            }
            log.warn("TOKEN_ENC_KEY is not set; using ephemeral in-memory dev key. Set TOKEN_ENC_KEY in .env!");
            byte[] fallback = MessageDigest.getInstance("SHA-256")
                    .digest("dev-ephemeral-token-enc-key".getBytes(StandardCharsets.UTF_8));
            return new SecretKeySpec(fallback, "AES");
        } catch (Exception e) {
            throw new IllegalStateException("Failed to initialize AES-GCM key", e);
        }
    }

    public String encrypt(String plaintext) {
        if (plaintext == null || plaintext.isEmpty()) {
            return null;
        }
        try {
            byte[] iv = new byte[GCM_IV_LENGTH];
            secureRandom.nextBytes(iv);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, secretKey, new GCMParameterSpec(GCM_TAG_LENGTH, iv));
            byte[] ciphertext = cipher.doFinal(plaintext.getBytes(StandardCharsets.UTF_8));
            ByteBuffer buffer = ByteBuffer.allocate(iv.length + ciphertext.length);
            buffer.put(iv);
            buffer.put(ciphertext);
            return PREFIX + Base64.getEncoder().encodeToString(buffer.array());
        } catch (Exception e) {
            throw new IllegalStateException("Token encryption failed", e);
        }
    }

    public String decrypt(String encrypted) {
        if (encrypted == null || encrypted.isEmpty()) {
            return null;
        }
        if (!encrypted.startsWith(PREFIX)) {
            // Backward compatibility for legacy unencrypted tokens migrated from user_google_tokens
            return encrypted;
        }
        try {
            byte[] decoded = Base64.getDecoder().decode(encrypted.substring(PREFIX.length()));
            ByteBuffer buffer = ByteBuffer.wrap(decoded);
            byte[] iv = new byte[GCM_IV_LENGTH];
            buffer.get(iv);
            byte[] ciphertext = new byte[buffer.remaining()];
            buffer.get(ciphertext);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, secretKey, new GCMParameterSpec(GCM_TAG_LENGTH, iv));
            return new String(cipher.doFinal(ciphertext), StandardCharsets.UTF_8);
        } catch (Exception e) {
            throw new IllegalStateException("Token decryption failed", e);
        }
    }
}
