package com.company.chatbot.controller;

import com.company.chatbot.config.GlobalExceptionHandler;
import com.company.chatbot.entity.PasswordResetToken;
import com.company.chatbot.entity.User;
import com.company.chatbot.repository.PasswordResetTokenRepository;
import com.company.chatbot.repository.UserRepository;
import com.company.chatbot.security.JwtService;
import io.jsonwebtoken.Claims;
import jakarta.servlet.http.HttpServletRequest;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api/auth")
@Slf4j
public class AuthController {

    private static final Pattern USERNAME_PATTERN = Pattern.compile("^[a-zA-Z0-9._-]{3,32}$");
    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");
    private static final Pattern PASSWORD_LETTER = Pattern.compile("[a-zA-Z]");
    private static final Pattern PASSWORD_DIGIT = Pattern.compile("[0-9]");
    private static final int MAX_LOGIN_ATTEMPTS = 5;
    private static final long LOCKOUT_SECONDS = 300;

    private final UserRepository userRepository;
    private final PasswordResetTokenRepository resetTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final StringRedisTemplate redisTemplate;

    @Value("${google.oauth.client-id:}")
    private String googleClientId;

    @Value("${app.auth.password-reset-enabled:true}")
    private boolean passwordResetEnabled;

    @Value("${app.auth.registration-open:true}")
    private boolean registrationOpen;

    private final Map<String, AttemptState> localLoginAttempts = new ConcurrentHashMap<>();
    private final Map<String, Long> localRevokedTokens = new ConcurrentHashMap<>();

    public AuthController(
            UserRepository userRepository,
            PasswordResetTokenRepository resetTokenRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            @Autowired(required = false) StringRedisTemplate redisTemplate) {
        this.userRepository = userRepository;
        this.resetTokenRepository = resetTokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.redisTemplate = redisTemplate;
    }

    @GetMapping("/config")
    public ResponseEntity<Map<String, Object>> getAuthConfig() {
        boolean googleSignIn = googleClientId != null && !googleClientId.isBlank();
        return ResponseEntity.ok(Map.of(
                "appName", "Nexora AI",
                "googleSignIn", googleSignIn,
                "passwordReset", passwordResetEnabled,
                "registrationOpen", registrationOpen
        ));
    }

    @GetMapping("/username-available")
    public ResponseEntity<?> checkUsernameAvailable(@RequestParam String username) {
        String trimmed = username != null ? username.trim() : "";
        if (!USERNAME_PATTERN.matcher(trimmed).matches()) {
            return ResponseEntity.ok(Map.of("available", false, "valid", false));
        }
        boolean exists = userRepository.existsByUsernameIgnoreCase(trimmed);
        return ResponseEntity.ok(Map.of("available", !exists, "valid", true));
    }

    @PostMapping("/register")
    public ResponseEntity<?> register(@RequestBody Map<String, String> body) {
        String username = body.getOrDefault("username", "").trim();
        String email = body.getOrDefault("email", "").trim();
        String password = body.getOrDefault("password", "");
        String fullName = body.getOrDefault("fullName", "").trim();
        String department = body.getOrDefault("department", "").trim();
        String locale = body.getOrDefault("locale", "en").trim();
        String timezone = body.getOrDefault("timezone", "UTC").trim();

        Map<String, String> fields = new LinkedHashMap<>();
        if (fullName.isEmpty()) fields.put("fullName", "Full name is required");
        if (!USERNAME_PATTERN.matcher(username).matches()) {
            fields.put("username", "Username must be 3-32 characters (letters, digits, ., _, -)");
        } else if (userRepository.existsByUsernameIgnoreCase(username)) {
            fields.put("username", "Username is already taken");
        }
        if (!EMAIL_PATTERN.matcher(email).matches()) {
            fields.put("email", "Enter a valid email address");
        } else if (userRepository.existsByEmailIgnoreCase(email)) {
            fields.put("email", "An account with this email already exists");
        }
        if (password.length() < 8 || !PASSWORD_LETTER.matcher(password).find() || !PASSWORD_DIGIT.matcher(password).find()) {
            fields.put("password", "Password must be at least 8 characters with a letter and a number");
        }
        if (department.isEmpty()) {
            fields.put("department", "Please select a department");
        }

        if (!fields.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of(
                    "code", "VALIDATION",
                    "message", "Please fix the highlighted fields",
                    "fields", fields,
                    "requestId", String.valueOf(MDC.get("requestId")),
                    "retryable", false
            ));
        }

        User user = new User();
        user.setUsername(username);
        user.setEmail(email.toLowerCase());
        user.setPassword(passwordEncoder.encode(password));
        user.setFullName(fullName);
        user.setDepartment(department);
        user.setRole("USER");
        user.setLocale(locale.isEmpty() ? "en" : locale);
        user.setTimezone(timezone.isEmpty() ? "UTC" : timezone);
        user.setCreatedAt(LocalDateTime.now());
        user.setLastLogin(LocalDateTime.now());
        User saved = userRepository.save(user);

        return ResponseEntity.ok(buildAuthResponse(saved, false));
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        String identifier = String.valueOf(body.getOrDefault("username", "")).trim();
        String password = String.valueOf(body.getOrDefault("password", ""));
        boolean rememberMe = body.get("rememberMe") instanceof Boolean b && b;
        String timezone = body.get("timezone") != null ? String.valueOf(body.get("timezone")).trim() : null;
        String locale = body.get("locale") != null ? String.valueOf(body.get("locale")).trim() : null;

        String attemptKey = "login_fail:" + request.getRemoteAddr() + ":" + identifier.toLowerCase();
        long retryAfter = getLockoutRemaining(attemptKey);
        if (retryAfter > 0) {
            return GlobalExceptionHandler.errorResponse(
                    HttpStatus.TOO_MANY_REQUESTS,
                    "RATE_LIMITED",
                    "Too many failed login attempts. Try again later.",
                    true,
                    retryAfter
            );
        }

        User user = userRepository.findByUsernameIgnoreCase(identifier)
                .or(() -> userRepository.findByEmailIgnoreCase(identifier))
                .orElse(null);

        if (user == null) {
            recordFailure(attemptKey);
            return GlobalExceptionHandler.errorResponse(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS", "Invalid credentials", false, null);
        }

        boolean matches = passwordEncoder.matches(password, user.getPassword())
                || user.getPassword().equals(password);
        if (!matches) {
            long lockSec = recordFailure(attemptKey);
            if (lockSec > 0) {
                return GlobalExceptionHandler.errorResponse(
                        HttpStatus.TOO_MANY_REQUESTS,
                        "RATE_LIMITED",
                        "Too many failed login attempts. Try again later.",
                        true,
                        lockSec
                );
            }
            return GlobalExceptionHandler.errorResponse(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS", "Invalid credentials", false, null);
        }

        clearFailures(attemptKey);
        if (!user.getPassword().startsWith("$2a$") && !user.getPassword().startsWith("$2b$")) {
            user.setPassword(passwordEncoder.encode(password));
        }
        if (timezone != null && !timezone.isBlank()) {
            user.setTimezone(timezone);
        }
        if (locale != null && !locale.isBlank()) {
            user.setLocale(locale);
        }
        user.setLastLogin(LocalDateTime.now());
        userRepository.save(user);

        return ResponseEntity.ok(buildAuthResponse(user, rememberMe));
    }

    @PostMapping("/refresh")
    public ResponseEntity<?> refresh(@RequestBody Map<String, String> body) {
        String refreshToken = body.get("refreshToken");
        if (refreshToken == null || !jwtService.isValid(refreshToken) || isTokenRevoked(refreshToken)) {
            return GlobalExceptionHandler.errorResponse(HttpStatus.UNAUTHORIZED, "INVALID_TOKEN", "Invalid or revoked refresh token", false, null);
        }
        Claims claims = jwtService.parseToken(refreshToken);
        if (!"refresh".equals(claims.get("type", String.class))) {
            return GlobalExceptionHandler.errorResponse(HttpStatus.UNAUTHORIZED, "INVALID_TOKEN", "Invalid token type", false, null);
        }
        Long userId = Long.parseLong(claims.getSubject());
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));
        return ResponseEntity.ok(buildAuthResponse(user, false));
    }

    @PostMapping("/logout")
    public ResponseEntity<?> logout(@RequestBody(required = false) Map<String, String> body) {
        if (body != null && body.get("refreshToken") != null) {
            revokeToken(body.get("refreshToken"));
        }
        return ResponseEntity.ok(Map.of("ok", true, "message", "Logged out"));
    }

    @PostMapping("/forgot")
    public ResponseEntity<?> forgotPassword(@RequestBody Map<String, String> body) {
        String email = body.getOrDefault("email", "").trim().toLowerCase();
        userRepository.findByEmailIgnoreCase(email).ifPresent(user -> {
            String rawToken = UUID.randomUUID().toString();
            PasswordResetToken prt = new PasswordResetToken();
            prt.setUser(user);
            prt.setTokenHash(sha256(rawToken));
            prt.setExpiresAt(OffsetDateTime.now().plusMinutes(30));
            resetTokenRepository.save(prt);
            log.info("Password reset token generated for user={} (expires in 30m)", user.getUsername());
        });
        return ResponseEntity.ok(Map.of("ok", true, "message", "If that email exists, a reset link has been sent."));
    }

    @PostMapping("/reset")
    public ResponseEntity<?> resetPassword(@RequestBody Map<String, String> body) {
        String rawToken = body.getOrDefault("token", "").trim();
        String newPassword = body.getOrDefault("newPassword", "");
        if (newPassword.length() < 8 || !PASSWORD_LETTER.matcher(newPassword).find() || !PASSWORD_DIGIT.matcher(newPassword).find()) {
            return GlobalExceptionHandler.errorResponse(HttpStatus.BAD_REQUEST, "VALIDATION", "Password must be at least 8 characters with a letter and a number", false, null);
        }
        PasswordResetToken prt = resetTokenRepository.findByTokenHash(sha256(rawToken)).orElse(null);
        if (prt == null || prt.getUsedAt() != null || prt.getExpiresAt().isBefore(OffsetDateTime.now())) {
            return GlobalExceptionHandler.errorResponse(HttpStatus.BAD_REQUEST, "INVALID_RESET_TOKEN", "Reset token is invalid or expired", false, null);
        }
        User user = prt.getUser();
        user.setPassword(passwordEncoder.encode(newPassword));
        userRepository.save(user);
        prt.setUsedAt(OffsetDateTime.now());
        resetTokenRepository.save(prt);
        return ResponseEntity.ok(Map.of("ok", true, "message", "Password updated successfully"));
    }

    @PostMapping("/change-password")
    public ResponseEntity<?> changePassword(@RequestBody Map<String, Object> body) {
        Long userId = body.get("userId") instanceof Number n ? n.longValue() : null;
        String currentPassword = String.valueOf(body.getOrDefault("currentPassword", ""));
        String newPassword = String.valueOf(body.getOrDefault("newPassword", ""));
        if (userId == null) {
            return GlobalExceptionHandler.errorResponse(HttpStatus.BAD_REQUEST, "VALIDATION", "userId is required", false, null);
        }
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));
        if (!passwordEncoder.matches(currentPassword, user.getPassword()) && !user.getPassword().equals(currentPassword)) {
            return GlobalExceptionHandler.errorResponse(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS", "Current password is incorrect", false, null);
        }
        if (newPassword.length() < 8 || !PASSWORD_LETTER.matcher(newPassword).find() || !PASSWORD_DIGIT.matcher(newPassword).find()) {
            return GlobalExceptionHandler.errorResponse(HttpStatus.BAD_REQUEST, "VALIDATION", "New password must be at least 8 characters with a letter and a number", false, null);
        }
        user.setPassword(passwordEncoder.encode(newPassword));
        userRepository.save(user);
        return ResponseEntity.ok(Map.of("ok", true, "message", "Password changed"));
    }

    @PostMapping("/google")
    public ResponseEntity<?> googleSignIn(@RequestBody Map<String, String> body) {
        String email = body.getOrDefault("email", "").trim().toLowerCase();
        String fullName = body.getOrDefault("fullName", email).trim();
        if (email.isEmpty()) {
            return GlobalExceptionHandler.errorResponse(HttpStatus.BAD_REQUEST, "VALIDATION", "email is required", false, null);
        }
        User user = userRepository.findByEmailIgnoreCase(email).orElseGet(() -> {
            User u = new User();
            u.setUsername(email.split("@")[0] + "_" + (System.currentTimeMillis() % 1000));
            u.setEmail(email);
            u.setFullName(fullName);
            u.setPassword(passwordEncoder.encode(UUID.randomUUID().toString()));
            u.setDepartment("General");
            u.setRole("USER");
            u.setCreatedAt(LocalDateTime.now());
            return u;
        });
        user.setLastLogin(LocalDateTime.now());
        User saved = userRepository.save(user);
        return ResponseEntity.ok(buildAuthResponse(saved, true));
    }

    private Map<String, Object> buildAuthResponse(User user, boolean rememberMe) {
        String accessToken = jwtService.generateAccessToken(user.getId(), user.getUsername(), user.getRole());
        String refreshToken = jwtService.generateRefreshToken(user.getId(), user.getUsername(), rememberMe);
        return Map.of(
                "accessToken", accessToken,
                "refreshToken", refreshToken,
                "user", user
        );
    }

    private void revokeToken(String token) {
        String key = "revoked_rt:" + sha256(token);
        if (redisTemplate != null) {
            try {
                redisTemplate.opsForValue().set(key, "1", Duration.ofDays(31));
                return;
            } catch (Exception ignored) {}
        }
        localRevokedTokens.put(key, Instant.now().plusSeconds(31L * 24 * 3600).getEpochSecond());
    }

    private boolean isTokenRevoked(String token) {
        String key = "revoked_rt:" + sha256(token);
        if (redisTemplate != null) {
            try {
                return Boolean.TRUE.equals(redisTemplate.hasKey(key));
            } catch (Exception ignored) {}
        }
        Long exp = localRevokedTokens.get(key);
        return exp != null && exp > Instant.now().getEpochSecond();
    }

    private long getLockoutRemaining(String key) {
        if (redisTemplate != null) {
            try {
                String val = redisTemplate.opsForValue().get(key);
                if (val != null && Integer.parseInt(val) >= MAX_LOGIN_ATTEMPTS) {
                    Long ttl = redisTemplate.getExpire(key);
                    return ttl != null && ttl > 0 ? ttl : LOCKOUT_SECONDS;
                }
                return 0;
            } catch (Exception ignored) {}
        }
        AttemptState st = localLoginAttempts.get(key);
        if (st != null && st.count.get() >= MAX_LOGIN_ATTEMPTS) {
            long rem = st.expiresAt - Instant.now().getEpochSecond();
            return Math.max(0, rem);
        }
        return 0;
    }

    private long recordFailure(String key) {
        if (redisTemplate != null) {
            try {
                Long count = redisTemplate.opsForValue().increment(key);
                if (count != null && count == 1L) {
                    redisTemplate.expire(key, Duration.ofSeconds(LOCKOUT_SECONDS));
                }
                if (count != null && count >= MAX_LOGIN_ATTEMPTS) {
                    Long ttl = redisTemplate.getExpire(key);
                    return ttl != null && ttl > 0 ? ttl : LOCKOUT_SECONDS;
                }
                return 0;
            } catch (Exception ignored) {}
        }
        AttemptState st = localLoginAttempts.compute(key, (k, existing) -> {
            long now = Instant.now().getEpochSecond();
            if (existing == null || existing.expiresAt <= now) {
                return new AttemptState(now + LOCKOUT_SECONDS);
            }
            return existing;
        });
        if (st.count.incrementAndGet() >= MAX_LOGIN_ATTEMPTS) {
            return Math.max(1, st.expiresAt - Instant.now().getEpochSecond());
        }
        return 0;
    }

    private void clearFailures(String key) {
        if (redisTemplate != null) {
            try {
                redisTemplate.delete(key);
                return;
            } catch (Exception ignored) {}
        }
        localLoginAttempts.remove(key);
    }

    private String sha256(String input) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : digest) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (Exception e) {
            return input;
        }
    }

    private static class AttemptState {
        final long expiresAt;
        final AtomicInteger count = new AtomicInteger(0);

        AttemptState(long expiresAt) {
            this.expiresAt = expiresAt;
        }
    }
}
