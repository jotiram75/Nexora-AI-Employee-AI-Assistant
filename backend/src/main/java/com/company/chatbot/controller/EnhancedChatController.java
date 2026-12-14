package com.company.chatbot.controller;

import com.company.chatbot.dto.*;
import com.company.chatbot.entity.ChatMessage;
import com.company.chatbot.entity.User;
import com.company.chatbot.repository.ChatMessageRepository;
import com.company.chatbot.repository.UserRepository;
import com.company.chatbot.service.ChatService;
import com.company.chatbot.service.GamificationService;
import com.company.chatbot.service.RagApiService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;

@RestController
@RequestMapping("/api/enhanced-chat")
@RequiredArgsConstructor
@Slf4j
public class EnhancedChatController {

    private final ChatService chatService;
    private final RagApiService ragApiService;
    private final ChatMessageRepository chatMessageRepository; // ⭐ ADD THIS
    private final UserRepository userRepository; // ⭐ ADD THIS
    private final GamificationService gamificationService; // ⭐ ADD THIS

    // Enhanced chat endpoint with app data context
    @PostMapping("/contextual-message")
    public ResponseEntity<ContextualChatResponse> sendContextualMessage(@RequestBody ContextualQueryRequest request) {
        log.info("📱 Enhanced chat message from user: {}", request.getUserId());

        // 🔴 ADD THIS - Log the full request
        log.info("📱 Full request received - Query: '{}', UserId: '{}', IncludeAppData: {}, IncludeKB: {}",
                request.getQuery(),
                request.getUserId(),
                request.getIncludeAppData(),
                request.getIncludeKnowledgeBase());

        // 🔴 ADD VALIDATION
        if (request.getUserId() == null || request.getUserId().trim().isEmpty()) {
            log.error("❌ User ID is null or empty! Cannot process request.");
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "User ID is required. Received: " + request.getUserId()
            );
        }

        // ⭐ ADD DATABASE PERSISTENCE - Save message BEFORE getting response
        Long userId;
        try {
            userId = Long.parseLong(request.getUserId());
        } catch (NumberFormatException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid user ID format");
        }

        // Find user
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));

        // Get response from RAG
        ContextualChatResponse response = ragApiService.askContextual(request);

        // ⭐ CRITICAL: Save message to database
        int pointsEarned = gamificationService.awardPointsForMessage(user);

        ChatMessage chatMessage = new ChatMessage();
        chatMessage.setUser(user);
        chatMessage.setUserMessage(request.getQuery());
        chatMessage.setBotResponse(response.getAnswer());
        chatMessage.setResponseTimeMs((long)(response.getTimeSeconds() * 1000));
        chatMessage.setPointsEarned(pointsEarned);
        chatMessage = chatMessageRepository.save(chatMessage);

        // Update user stats
        user.setMessagesSent(user.getMessagesSent() + 1);
        userRepository.save(user);

        // Check achievements
        gamificationService.checkAndAwardAchievements(user);

        log.info("✅ Enhanced message saved to DB with ID: {}", chatMessage.getId());

        return ResponseEntity.ok(response);
    }

    // Get contextual suggestions based on user's app data
    @GetMapping("/suggestions/{userId}")
    public ResponseEntity<SuggestionResponse> getSuggestions(
            @PathVariable Long userId,
            @RequestParam(required = false) String context) {
        log.info("💡 Getting suggestions for user: {} with context: {}", userId, context);
        SuggestionResponse response = chatService.getContextualSuggestions(userId, context);
        return ResponseEntity.ok(response);
    }

    // Index app data (for syncing from frontend)
    @PostMapping("/index-app-data")
    public ResponseEntity<Map<String, Object>> indexAppData(@RequestBody AppDataRequest request) {
        log.info("📥 Indexing app data for user: {}, type: {}, count: {}",
                request.getUserId(), request.getDataType(), request.getDataList().size());
        // 🔴 ADD DEBUG LOGGING
        log.info("📥 INDEXING DEBUG - UserId: '{}', Type: '{}', ListSize: {}",
                request.getUserId(),
                request.getDataType(),
                request.getDataList() != null ? request.getDataList().size() : 0);

        // 🔴 VALIDATE USER ID
        if (request.getUserId() == null || request.getUserId().trim().isEmpty()) {
            log.error("❌ USER ID IS NULL OR EMPTY IN INDEX REQUEST!");
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "User ID is required for app data indexing"
            );
        }

        // 🔴 LOG FIRST DATA ITEM
        if (request.getDataList() != null && !request.getDataList().isEmpty()) {
            log.info("📥 First data item userId: {}",
                    request.getDataList().get(0).get("user_id"));
        }
        Map<String, Object> response = ragApiService.indexAppData(request);
        return ResponseEntity.ok(response);
    }

    // Clear user's app data from RAG system
    @DeleteMapping("/clear-app-data/{userId}")
    public ResponseEntity<Map<String, Object>> clearAppData(@PathVariable String userId) {
        log.info("🧹 Clearing app data for user: {}", userId);
        Map<String, Object> response = ragApiService.clearUserAppData(userId);
        return ResponseEntity.ok(response);
    }

    // Get RAG system health with app data stats
    @GetMapping("/rag-health")
    public ResponseEntity<Map<String, Object>> getRagHealth() {
        try {
            boolean healthy = ragApiService.isHealthy();
            return ResponseEntity.ok(Map.of(
                    "status", healthy ? "healthy" : "degraded",
                    "service", "enhanced-rag-api",
                    "timestamp", System.currentTimeMillis()
            ));
        } catch (Exception e) {
            return ResponseEntity.ok(Map.of(
                    "status", "unhealthy",
                    "error", e.getMessage(),
                    "timestamp", System.currentTimeMillis()
            ));
        }
    }
}