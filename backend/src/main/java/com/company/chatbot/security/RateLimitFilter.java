package com.company.chatbot.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

@Component
@Slf4j
public class RateLimitFilter extends OncePerRequestFilter {

    private final StringRedisTemplate redisTemplate;
    private final int userRpm;
    private final Map<String, WindowCounter> localCounters = new ConcurrentHashMap<>();

    public RateLimitFilter(
            @Autowired(required = false) StringRedisTemplate redisTemplate,
            @Value("${app.rate-limit.user-rpm:60}") int userRpm) {
        this.redisTemplate = redisTemplate;
        this.userRpm = userRpm;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        String path = request.getRequestURI();
        if (!path.startsWith("/api/agent") && !path.startsWith("/api/chat")) {
            filterChain.doFilter(request, response);
            return;
        }

        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        String keySubject = (auth != null && auth.isAuthenticated())
                ? String.valueOf(auth.getPrincipal())
                : request.getRemoteAddr();

        long minuteBucket = Instant.now().getEpochSecond() / 60;
        String key = "rl:user:" + keySubject + ":" + minuteBucket;

        long count = incrementCounter(key);
        if (count > userRpm) {
            long retryAfterSec = 60 - (Instant.now().getEpochSecond() % 60);
            response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
            response.setContentType("application/json");
            String reqId = org.slf4j.MDC.get("requestId");
            response.getWriter().write("{\"code\":\"RATE_LIMITED\",\"message\":\"Rate limit exceeded. Try again shortly.\",\"requestId\":\""
                    + (reqId != null ? reqId : "") + "\",\"retryable\":true,\"retryAfterSec\":" + retryAfterSec + "}");
            return;
        }
        filterChain.doFilter(request, response);
    }

    private long incrementCounter(String key) {
        if (redisTemplate != null) {
            try {
                Long val = redisTemplate.opsForValue().increment(key);
                if (val != null && val == 1L) {
                    redisTemplate.expire(key, Duration.ofSeconds(65));
                }
                if (val != null) {
                    return val;
                }
            } catch (Exception e) {
                log.debug("Redis unavailable for rate limiting, using in-memory fallback: {}", e.getMessage());
            }
        }
        WindowCounter wc = localCounters.compute(key, (k, existing) -> {
            long now = Instant.now().getEpochSecond();
            if (existing == null || now - existing.windowStart > 65) {
                return new WindowCounter(now);
            }
            return existing;
        });
        return wc.count.incrementAndGet();
    }

    private static class WindowCounter {
        final long windowStart;
        final AtomicInteger count = new AtomicInteger(0);

        WindowCounter(long windowStart) {
            this.windowStart = windowStart;
        }
    }
}
