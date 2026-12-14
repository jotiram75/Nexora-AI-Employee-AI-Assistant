package com.company.chatbot.controller;

import com.company.chatbot.entity.IntegrationConnection;
import com.company.chatbot.repository.IntegrationConnectionRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.reactive.function.client.WebClient;

import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/status")
@Slf4j
public class StatusController {

    private final WebClient ragWebClient;
    private final StringRedisTemplate redisTemplate;
    private final IntegrationConnectionRepository connectionRepository;

    public StatusController(
            WebClient ragWebClient,
            @Autowired(required = false) StringRedisTemplate redisTemplate,
            IntegrationConnectionRepository connectionRepository) {
        this.ragWebClient = ragWebClient;
        this.redisTemplate = redisTemplate;
        this.connectionRepository = connectionRepository;
    }

    @GetMapping
    public ResponseEntity<Map<String, Object>> getStatus(@RequestParam(required = false) Long userId) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("api", "healthy");

        // RAG & LLM health
        String ragStatus = "unhealthy";
        String llmStatus = "unknown";
        try {
            Map<String, Object> ragHealth = ragWebClient.get()
                    .uri("/health")
                    .retrieve()
                    .bodyToMono(new ParameterizedTypeReference<Map<String, Object>>() {})
                    .timeout(Duration.ofSeconds(5))
                    .block();
            if (ragHealth != null) {
                ragStatus = String.valueOf(ragHealth.getOrDefault("status", "healthy"));
                llmStatus = "healthy".equals(ragStatus) ? "healthy" : "degraded";
            }
        } catch (Exception e) {
            log.debug("RAG health check failed: {}", e.getMessage());
        }
        result.put("rag", ragStatus);
        result.put("llm", llmStatus);

        // Redis health
        String redisStatus = "unavailable";
        if (redisTemplate != null) {
            try {
                String pong = redisTemplate.getConnectionFactory().getConnection().ping();
                redisStatus = "PONG".equalsIgnoreCase(pong) ? "healthy" : "degraded";
            } catch (Exception e) {
                redisStatus = "unhealthy";
            }
        }
        result.put("redis", redisStatus);

        // Per-integration status if userId supplied
        Map<String, String> integrations = new LinkedHashMap<>();
        if (userId != null) {
            for (IntegrationConnection c : connectionRepository.findByUserId(userId)) {
                integrations.put(c.getProviderKey(), c.getStatus());
            }
        }
        result.put("integrations", integrations);
        return ResponseEntity.ok(result);
    }
}
