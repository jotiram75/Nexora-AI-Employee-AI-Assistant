package com.company.chatbot.service;

import com.company.chatbot.dto.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.Data;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Mono;

import java.time.Duration;
import java.util.Map;

@Service
@Slf4j
public class RagApiService {

    private final WebClient webClient;
    private final String baseUrl;
    private final long timeout;

    public RagApiService(
            @Value("${rag.api.base-url}") String baseUrl,
            @Value("${rag.api.timeout}") long timeout) {
        this.baseUrl = baseUrl;
        this.timeout = timeout;
        this.webClient = WebClient.builder()
                .baseUrl(baseUrl)
                .defaultHeader("Content-Type", "application/json")
                .build();
        log.info("✅ RAG API service initialized with base URL: {}", baseUrl);
    }

    // Original method (keep for backward compatibility)
    public String ask(String question) {
        return ask(question, 5, 200);
    }

    public String ask(String question, int k, int maxTokens) {
        RagApiRequest request = new RagApiRequest();
        request.setQuery(question);
        request.setK(k);
        request.setMaxTokens(maxTokens);

        try {
            log.info("📤 Sending to RAG API: {}?k={}&maxTokens={}", baseUrl, k, maxTokens);

            RagApiResponse response = webClient.post()
                    .uri("/ask")
                    .bodyValue(request)
                    .retrieve()
                    .onStatus(status -> status.isError(), clientResponse -> {
                        log.error("❌ RAG API HTTP error: {}", clientResponse.statusCode());
                        return clientResponse.releaseBody()
                                .then(Mono.error(new RuntimeException("HTTP " + clientResponse.statusCode())));
                    })
                    .bodyToMono(RagApiResponse.class)
                    .timeout(Duration.ofMillis(timeout))
                    .doOnSuccess(r -> log.info("✅ RAG API response received"))
                    .doOnError(e -> log.error("❌ RAG API call failed: {}", e.getMessage()))
                    .block();

            if (response != null && response.getAnswer() != null) {
                log.info("✅ Response length: {} characters", response.getAnswer().length());
                return response.getAnswer();
            } else {
                log.error("❌ Null response from RAG API");
                return "I apologize, but I couldn't generate a response at this moment. Please try again.";
            }
        } catch (Exception e) {
            log.error("❌ Exception calling RAG API: {}", e.getMessage());
            String reason = e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName();
            return "I apologize, but I'm currently unable to connect to the knowledge base. Error: " + reason;
        }
    }

    // NEW: Enhanced contextual asking with app data
    public ContextualChatResponse askContextual(ContextualQueryRequest request) {
        try {
            log.info("🤖 Contextual query from user {}: {}", request.getUserId(),
                    request.getQuery().length() > 50 ? request.getQuery().substring(0, 50) + "..." : request.getQuery());

            ObjectMapper mapper = new ObjectMapper();
            String requestJson = mapper.writeValueAsString(request);
            log.info("🤖 Sending to RAG API: {}", requestJson);

            ContextualChatResponse response = webClient.post()
                    .uri("/ask-contextual")
                    .bodyValue(request)
                    .retrieve()
                    .onStatus(status -> status.isError(), clientResponse -> {
                        log.error("❌ Contextual RAG API HTTP error: {}", clientResponse.statusCode());
                        return clientResponse.releaseBody()
                                .then(Mono.error(new RuntimeException("HTTP " + clientResponse.statusCode())));
                    })
                    .bodyToMono(ContextualChatResponse.class)
                    .timeout(Duration.ofMillis(timeout))
                    .doOnSuccess(r -> log.info("✅ Contextual response received for user {}", request.getUserId()))
                    .doOnError(e -> log.error("❌ Contextual RAG API call failed: {}", e.getMessage()))
                    .block();

            if (response != null && response.getAnswer() != null) {
                log.info("✅ Contextual response length: {} characters | Has app data: {}",
                        response.getAnswer().length(), response.getHasAppData());
                return response;
            } else {
                log.error("❌ Null contextual response from RAG API");
                return new ContextualChatResponse(
                        "I apologize, but I couldn't generate a response at this moment. Please try again.",
                        request.getQuery(),
                        request.getUserId(),
                        0,
                        0.0,
                        false
                );
            }
        } catch (Exception e) {
            log.error("❌ Exception calling contextual RAG API: {}", e.getMessage());
            String reason = e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName();
            return new ContextualChatResponse(
                    "I apologize, but I'm currently unable to connect to your app data. Error: " + reason,
                    request.getQuery(),
                    request.getUserId(),
                    0,
                    0.0,
                    false
            );
        }
    }

    // NEW: Index app data to RAG system
    public Map<String, Object> indexAppData(AppDataRequest request) {
        try {
            log.info("📥 Indexing {} {} items for user {}",
                    request.getDataList().size(), request.getDataType(), request.getUserId());

            Map<String, Object> response = webClient.post()
                    .uri("/index-app-data")
                    .bodyValue(request)
                    .retrieve()
                    .onStatus(status -> status.isError(), clientResponse -> {
                        log.error("❌ Index app data HTTP error: {}", clientResponse.statusCode());
                        return Mono.error(new RuntimeException("HTTP " + clientResponse.statusCode()));
                    })
                    .bodyToMono(Map.class)
                    .timeout(Duration.ofMillis(timeout))
                    .doOnSuccess(r -> log.info("✅ App data indexed successfully for user {}", request.getUserId()))
                    .doOnError(e -> log.error("❌ Index app data failed: {}", e.getMessage()))
                    .block();

            return response != null ? response : Map.of("status", "error", "message", "No response");
        } catch (Exception e) {
            log.error("❌ Exception indexing app data: {}", e.getMessage());
            return Map.of("status", "error", "message", e.getMessage());
        }
    }

    // NEW: Get contextual suggestions
    public SuggestionResponse getSuggestions(SuggestionRequest request) {
        try {
            log.info("💡 Getting suggestions for user {}", request.getUserId());

            SuggestionResponse response = webClient.post()
                    .uri("/get-suggestions")
                    .bodyValue(request)
                    .retrieve()
                    .onStatus(status -> status.isError(), clientResponse -> {
                        log.error("❌ Get suggestions HTTP error: {}", clientResponse.statusCode());
                        return Mono.error(new RuntimeException("HTTP " + clientResponse.statusCode()));
                    })
                    .bodyToMono(SuggestionResponse.class)
                    .timeout(Duration.ofMillis(timeout))
                    .doOnSuccess(r -> log.info("✅ Got {} suggestions for user {}",
                            r.getSuggestions().size(), request.getUserId()))
                    .doOnError(e -> log.error("❌ Get suggestions failed: {}", e.getMessage()))
                    .block();

            if (response != null && response.getSuggestions() != null) {
                return response;
            } else {
                log.error("❌ Null suggestions response");
                return new SuggestionResponse(
                        java.util.List.of(
                                "What are my upcoming meetings?",
                                "Show me urgent emails",
                                "Help me with email responses",
                                "What should I work on today?",
                                "Summarize my recent activity"
                        ),
                        "default",
                        request.getUserId(),
                        0
                );
            }
        } catch (Exception e) {
            log.error("❌ Exception getting suggestions: {}", e.getMessage());
            return new SuggestionResponse(
                    java.util.List.of(
                            "What are my priorities today?",
                            "Help me organize my tasks",
                            "What deadlines are coming up?"
                    ),
                    "error",
                    request.getUserId(),
                    0
            );
        }
    }

    // NEW: Clear user's app data
    public Map<String, Object> clearUserAppData(String userId) {
        try {
            log.info("🧹 Clearing app data for user {}", userId);

            Map<String, Object> response = webClient.delete()
                    .uri("/clear-app-data/" + userId)
                    .retrieve()
                    .onStatus(status -> status.isError(), clientResponse -> {
                        log.error("❌ Clear app data HTTP error: {}", clientResponse.statusCode());
                        return Mono.error(new RuntimeException("HTTP " + clientResponse.statusCode()));
                    })
                    .bodyToMono(Map.class)
                    .timeout(Duration.ofMillis(timeout))
                    .doOnSuccess(r -> log.info("✅ Cleared app data for user {}", userId))
                    .doOnError(e -> log.error("❌ Clear app data failed: {}", e.getMessage()))
                    .block();

            return response != null ? response : Map.of("status", "error", "message", "No response");
        } catch (Exception e) {
            log.error("❌ Exception clearing app data: {}", e.getMessage());
            return Map.of("status", "error", "message", e.getMessage());
        }
    }

    public boolean isHealthy() {
        try {
            Map<String, Object> response = webClient.get()
                    .uri("/health")
                    .retrieve()
                    .bodyToMono(Map.class)
                    .timeout(Duration.ofMillis(10000))
                    .block();

            boolean healthy = response != null && "healthy".equals(response.get("status"));
            log.info("🏥 RAG API Health: {} - App data: {}", healthy, response != null ? response.get("app_data_count") : "N/A");
            return healthy;
        } catch (Exception e) {
            log.error("🏥 RAG API Health check failed: {}", e.getMessage());
            return false;
        }
    }

    @Data
    public static class RagApiRequest {
        private String query;
        private int k = 5;
        private int maxTokens = 200;
    }

    @Data
    public static class RagApiResponse {
        private String answer;
        private String query;
        private String model;
    }
}