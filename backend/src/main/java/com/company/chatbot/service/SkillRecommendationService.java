package com.company.chatbot.service;

import com.company.chatbot.entity.*;
import com.company.chatbot.repository.*;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Mono;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class SkillRecommendationService {

    private final UserRepository userRepository;
    private final SkillRepository skillRepository;
    private final UserSkillRepository userSkillRepository;
    private final SkillRecommendationRepository recommendationRepository;
    private final ChatMessageRepository chatMessageRepository;
    private final WebClient ragWebClient;

    /**
     * Generate personalized skill recommendations using RAG ontology
     */
    @Transactional
    public List<SkillRecommendation> generateRecommendations(Long userId) {
        try {
            User user = userRepository.findById(userId)
                    .orElseThrow(() -> new RuntimeException("User not found"));

            log.info("=== Generating RAG-based recommendations for: {} ===", user.getUsername());

            // Clear old recommendations
            recommendationRepository.deleteByUser(user);

            // Get user's recent messages
            List<ChatMessage> recentChats = chatMessageRepository
                    .findTop10ByUserOrderByCreatedAtDesc(user);

            if (recentChats.isEmpty()) {
                log.info("No chat history, returning default recommendations");
                return createDefaultRecommendations(user);
            }

            // Extract just the questions
            List<String> userMessages = recentChats.stream()
                    .map(ChatMessage::getUserMessage)
                    .collect(Collectors.toList());

            // Get user's existing skill IDs
            List<String> existingSkillIds = userSkillRepository.findByUser(user).stream()
                    .map(us -> us.getSkill().getExternalId())
                    .filter(Objects::nonNull)
                    .collect(Collectors.toList());

            // Call RAG recommendation endpoint
            log.info("📤 Calling RAG with {} messages, {} existing skills",
                    userMessages.size(), existingSkillIds.size());

            RagRecommendationRequest ragRequest = new RagRecommendationRequest();
            ragRequest.setUserMessages(userMessages);
            ragRequest.setDepartment(user.getDepartment());
            ragRequest.setExistingSkills(existingSkillIds);
            ragRequest.setMaxRecommendations(10);

            RagRecommendationResponse ragResponse = callRagRecommendations(ragRequest);

            if (ragResponse == null || ragResponse.getRecommendations() == null || ragResponse.getRecommendations().isEmpty()) {
                log.warn("No recommendations from RAG, using defaults");
                return createDefaultRecommendations(user);
            }

            log.info("✅ RAG returned {} recommendations", ragResponse.getRecommendations().size());

            // Convert RAG recommendations to our entities
            List<SkillRecommendation> recommendations = new ArrayList<>();

            for (RagSkillRecommendation ragRec : ragResponse.getRecommendations()) {
                try {
                    // Find or create skill from RAG ontology
                    Skill skill = findOrCreateSkillFromRag(ragRec);

                    // Create recommendation
                    SkillRecommendation rec = new SkillRecommendation();
                    rec.setUser(user);
                    rec.setSkill(skill);

                    // Ensure academicScore is valid
                    double academicScore = ragRec.getAcademicScore();
                    if (academicScore < 0 || academicScore > 1) {
                        academicScore = Math.max(0, Math.min(1, academicScore));
                    }
                    rec.setScore(academicScore * 100); // Convert to 0-100

                    rec.setType(determineRecommendationType(ragRec));
                    rec.setReason(ragRec.getReason());
                    rec.setIsDismissed(false);
                    rec.setCreatedAt(LocalDateTime.now());

                    recommendations.add(rec);
                    log.info("✅ Added recommendation: {} (score: {})",
                            skill.getName(), rec.getScore());

                } catch (Exception e) {
                    log.error("Error processing RAG recommendation: {}", e.getMessage());
                }
            }

            if (recommendations.isEmpty()) {
                log.warn("Could not process any RAG recommendations, using defaults");
                return createDefaultRecommendations(user);
            }

            // Save and return
            List<SkillRecommendation> saved = recommendationRepository.saveAll(recommendations);
            log.info("=== Saved {} recommendations ===", saved.size());

            return saved;

        } catch (Exception e) {
            log.error("FATAL ERROR: {}", e.getMessage(), e);
            throw new RuntimeException("Failed to generate recommendations: " + e.getMessage());
        }
    }

    /**
     * Call RAG recommendation API
     */
    private RagRecommendationResponse callRagRecommendations(RagRecommendationRequest request) {
        try {
            log.info("Making request to RAG service...");
            return ragWebClient.post()
                    .uri("/recommend")
                    .header("Content-Type", "application/json")
                    .bodyValue(request)
                    .retrieve()
                    .bodyToMono(RagRecommendationResponse.class)
                    .timeout(Duration.ofSeconds(30))
                    .doOnSuccess(r -> {
                        if (r != null && r.getRecommendations() != null) {
                            log.info("✅ RAG returned {} recommendations", r.getRecommendations().size());
                        } else {
                            log.warn("⚠️ RAG returned null or empty response");
                        }
                    })
                    .doOnError(e -> {
                        log.error("❌ RAG call failed: {}", e.getMessage());
                        log.error("Error details: ", e);
                    })
                    .block();

        } catch (Exception e) {
            log.error("Error calling RAG: {}", e.getMessage());
            log.error("Exception details: ", e);
            return null;
        }
    }

    /**
     * Find or create skill from RAG ontology data
     */
    private Skill findOrCreateSkillFromRag(RagSkillRecommendation ragRec) {
        if (ragRec.getSkillId() == null) {
            throw new IllegalArgumentException("Skill ID cannot be null");
        }

        String skillId = ragRec.getSkillId();
        String skillName = ragRec.getSkillName();

        if (skillName == null || skillName.trim().isEmpty()) {
            throw new IllegalArgumentException("Skill name cannot be null or empty");
        }

        // Try to find by external ID first
        Optional<Skill> existing = skillRepository.findByExternalId(skillId);
        if (existing.isPresent()) {
            log.debug("Found existing skill by external ID: {}", skillId);
            return existing.get();
        }

        // Try to find by name (case-insensitive)
        existing = skillRepository.findByNameIgnoreCase(skillName);
        if (existing.isPresent()) {
            Skill skill = existing.get();
            log.debug("Found existing skill by name: {}", skillName);
            // Update external ID if missing
            if (skill.getExternalId() == null) {
                skill.setExternalId(skillId);
                skillRepository.save(skill);
                log.info("Updated external ID for skill: {}", skillName);
            }
            return skill;
        }

        // Create new skill from RAG data
        Skill newSkill = new Skill();
        newSkill.setName(skillName);
        newSkill.setExternalId(skillId);
        newSkill.setDescription(ragRec.getDescription() != null ? ragRec.getDescription() : "");
        newSkill.setCategory(ragRec.getCategory() != null ? ragRec.getCategory() : "General");
        newSkill.setDifficultyLevel(ragRec.getDifficulty() != null ? ragRec.getDifficulty() : "MEDIUM");
        newSkill.setCreatedAt(LocalDateTime.now());

        log.info("Creating new skill from RAG: {}", skillName);
        return skillRepository.save(newSkill);
    }

    /**
     * Determine recommendation type from RAG data
     */
    private SkillRecommendation.RecommendationType determineRecommendationType(
            RagSkillRecommendation ragRec) {

        if (ragRec.getReason() == null) {
            return SkillRecommendation.RecommendationType.COMPLEMENTARY;
        }

        String reason = ragRec.getReason().toLowerCase();

        if (reason.contains("department")) {
            return SkillRecommendation.RecommendationType.DEPARTMENT_TRENDING;
        } else if (reason.contains("relevant") || reason.contains("questions")) {
            return SkillRecommendation.RecommendationType.CHAT_HISTORY_BASED;
        } else if (reason.contains("beginner")) {
            return SkillRecommendation.RecommendationType.WEAKNESS_BASED;
        } else {
            return SkillRecommendation.RecommendationType.COMPLEMENTARY;
        }
    }

    /**
     * Create default recommendations if RAG fails
     */
    private List<SkillRecommendation> createDefaultRecommendations(User user) {
        List<SkillRecommendation> defaults = new ArrayList<>();

        try {
            // Get some basic skills
            List<Skill> basicSkills = skillRepository.findByDifficultyLevel("EASY")
                    .stream()
                    .limit(3)
                    .collect(Collectors.toList());

            if (basicSkills.isEmpty()) {
                basicSkills = skillRepository.findAll().stream()
                        .limit(3)
                        .collect(Collectors.toList());
                log.info("No easy skills found, using first 3 available skills");
            }

            Set<Long> userSkillIds = userSkillRepository.findByUser(user).stream()
                    .map(us -> us.getSkill().getId())
                    .collect(Collectors.toSet());

            for (Skill skill : basicSkills) {
                if (!userSkillIds.contains(skill.getId())) {
                    SkillRecommendation rec = new SkillRecommendation();
                    rec.setUser(user);
                    rec.setSkill(skill);
                    rec.setScore(50.0);
                    rec.setType(SkillRecommendation.RecommendationType.COMPLEMENTARY);
                    rec.setReason("Recommended for getting started");
                    rec.setIsDismissed(false);
                    rec.setCreatedAt(LocalDateTime.now());
                    defaults.add(rec);
                    log.info("Added default recommendation: {}", skill.getName());
                }
            }

            if (!defaults.isEmpty()) {
                List<SkillRecommendation> saved = recommendationRepository.saveAll(defaults);
                log.info("Saved {} default recommendations", saved.size());
                return saved;
            }

        } catch (Exception e) {
            log.error("Error creating defaults: {}", e.getMessage());
        }

        log.warn("Could not create any default recommendations");
        return defaults;
    }

    /**
     * Sync skills from RAG ontology to database
     */
    @Transactional
    public int syncSkillsFromRag() {
        try {
            log.info("🔄 Syncing skills from RAG ontology...");

            // Call RAG to get all skills
            RagSkillsResponse response = ragWebClient.get()
                    .uri("/skills")
                    .retrieve()
                    .bodyToMono(RagSkillsResponse.class)
                    .timeout(Duration.ofSeconds(10))
                    .block();

            if (response == null || response.getSkills() == null || response.getSkills().isEmpty()) {
                log.warn("No skills returned from RAG");
                return 0;
            }

            log.info("Found {} skills in RAG ontology", response.getSkills().size());

            int synced = 0;
            for (RagSkill ragSkill : response.getSkills()) {
                try {
                    if (ragSkill.getSkillId() == null || ragSkill.getSkillName() == null) {
                        log.warn("Skipping skill with null ID or name");
                        continue;
                    }

                    // Check if exists
                    Optional<Skill> existing = skillRepository.findByExternalId(ragSkill.getSkillId());

                    if (existing.isEmpty()) {
                        // Create new
                        Skill newSkill = new Skill();
                        newSkill.setName(ragSkill.getSkillName());
                        newSkill.setExternalId(ragSkill.getSkillId());
                        newSkill.setDescription(ragSkill.getDescription() != null ? ragSkill.getDescription() : "");
                        newSkill.setCategory(ragSkill.getCategory() != null ? ragSkill.getCategory() : "General");
                        newSkill.setDifficultyLevel(ragSkill.getDifficulty() != null ? ragSkill.getDifficulty() : "MEDIUM");
                        newSkill.setCreatedAt(LocalDateTime.now());
                        skillRepository.save(newSkill);
                        synced++;
                        log.debug("Created new skill: {}", ragSkill.getSkillName());
                    }
                } catch (Exception e) {
                    log.error("Error syncing skill {}: {}", ragSkill.getSkillName(), e.getMessage());
                }
            }

            log.info("✅ Synced {} new skills from RAG", synced);
            return synced;

        } catch (Exception e) {
            log.error("Error syncing skills: {}", e.getMessage());
            return 0;
        }
    }

    // ==================== PUBLIC METHODS ====================

    public List<SkillRecommendation> getRecommendationsForUser(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("User not found"));
        return recommendationRepository.findByUserAndIsDismissed(user, false);
    }

    @Transactional
    public void dismissRecommendation(Long recommendationId) {
        SkillRecommendation recommendation = recommendationRepository.findById(recommendationId)
                .orElseThrow(() -> new RuntimeException("Recommendation not found"));
        recommendation.setIsDismissed(true);
        recommendationRepository.save(recommendation);
        log.info("Dismissed recommendation ID: {}", recommendationId);
    }

    @Transactional
    public UserSkill startLearningSkill(Long userId, Long skillId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("User not found"));
        Skill skill = skillRepository.findById(skillId)
                .orElseThrow(() -> new RuntimeException("Skill not found"));

        Optional<UserSkill> existing = userSkillRepository.findByUserAndSkill(user, skill);
        if (existing.isPresent()) {
            log.info("User already learning skill: {}", skill.getName());
            return existing.get();
        }

        UserSkill userSkill = new UserSkill();
        userSkill.setUser(user);
        userSkill.setSkill(skill);
        userSkill.setProficiencyLevel(0);
        userSkill.setTimesPracticed(0);
        userSkill.setStartedLearning(LocalDateTime.now());

        log.info("User {} started learning skill: {}", user.getUsername(), skill.getName());
        return userSkillRepository.save(userSkill);
    }

    // ==================== DTO CLASSES ====================

    @lombok.Data
    public static class RagRecommendationRequest {
        @JsonProperty("user_messages")
        private List<String> userMessages;

        @JsonProperty("department")
        private String department;

        @JsonProperty("existing_skills")
        private List<String> existingSkills;

        @JsonProperty("max_recommendations")
        private int maxRecommendations = 10;
    }

    @lombok.Data
    public static class RagRecommendationResponse {
        @JsonProperty("recommendations")
        private List<RagSkillRecommendation> recommendations;

        @JsonProperty("user_messages_count")
        private int userMessagesCount;

        @JsonProperty("department")
        private String department;
    }

    @lombok.Data
    public static class RagSkillRecommendation {
        @JsonProperty("skill_id")
        private String skillId;

        @JsonProperty("skill_name")
        private String skillName;

        @JsonProperty("category")
        private String category;

        @JsonProperty("difficulty")
        private String difficulty;

        @JsonProperty("description")
        private String description;

        @JsonProperty("similarity_score")
        private double similarityScore;

        @JsonProperty("academic_score")
        private double academicScore;

        @JsonProperty("reason")
        private String reason;
    }

    @lombok.Data
    public static class RagSkillsResponse {
        @JsonProperty("total_skills")
        private int totalSkills;

        @JsonProperty("skills")
        private List<RagSkill> skills;
    }

    @lombok.Data
    public static class RagSkill {
        @JsonProperty("skill_id")
        private String skillId;

        @JsonProperty("skill_name")
        private String skillName;

        @JsonProperty("category")
        private String category;

        @JsonProperty("difficulty")
        private String difficulty;

        @JsonProperty("description")
        private String description;
    }
}