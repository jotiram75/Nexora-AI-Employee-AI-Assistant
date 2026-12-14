package com.company.chatbot.controller;

import com.company.chatbot.entity.Skill;
import com.company.chatbot.entity.SkillRecommendation;
import com.company.chatbot.entity.UserSkill;
import com.company.chatbot.repository.SkillRepository;
import com.company.chatbot.repository.UserSkillRepository;
import com.company.chatbot.service.RagApiService;
import com.company.chatbot.service.SkillRecommendationService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/recommendations")
@RequiredArgsConstructor
@Slf4j
public class SkillRecommendationController {

    private final SkillRecommendationService recommendationService;
    private final SkillRepository skillRepository;
    private final UserSkillRepository userSkillRepository;
    private final RagApiService ragApiService;

    /**
     * Generate fresh recommendations for a user
     */
    @PostMapping("/users/{userId}/generate")
    public ResponseEntity<List<SkillRecommendation>> generateRecommendations(
            @PathVariable Long userId) {
        log.info("Generating recommendations for user: {}", userId);
        List<SkillRecommendation> recommendations =
                recommendationService.generateRecommendations(userId);
        return ResponseEntity.ok(recommendations);
    }

    /**
     * Get current recommendations for a user
     */
    @GetMapping("/users/{userId}")
    public ResponseEntity<List<SkillRecommendation>> getRecommendations(
            @PathVariable Long userId) {
        List<SkillRecommendation> recommendations =
                recommendationService.getRecommendationsForUser(userId);
        return ResponseEntity.ok(recommendations);
    }

    /**
     * Dismiss a recommendation
     */
    @PostMapping("/{recommendationId}/dismiss")
    public ResponseEntity<Map<String, String>> dismissRecommendation(
            @PathVariable Long recommendationId) {
        recommendationService.dismissRecommendation(recommendationId);
        return ResponseEntity.ok(Map.of("message", "Recommendation dismissed"));
    }

    /**
     * Start learning a skill
     */
    @PostMapping("/users/{userId}/skills/{skillId}/start")
    public ResponseEntity<UserSkill> startLearningSkill(
            @PathVariable Long userId,
            @PathVariable Long skillId) {
        UserSkill userSkill = recommendationService.startLearningSkill(userId, skillId);
        return ResponseEntity.ok(userSkill);
    }

    /**
     * Get all skills for a user
     */
    @GetMapping("/users/{userId}/skills")
    public ResponseEntity<List<UserSkill>> getUserSkills(@PathVariable Long userId) {
        var user = new com.company.chatbot.entity.User();
        user.setId(userId);
        List<UserSkill> skills = userSkillRepository.findByUser(user);
        return ResponseEntity.ok(skills);
    }

    /**
     * Get all available skills
     */
    @GetMapping("/skills")
    public ResponseEntity<List<Skill>> getAllSkills() {
        return ResponseEntity.ok(skillRepository.findAll());
    }

    /**
     * Update skill proficiency
     */
    @PutMapping("/users/{userId}/skills/{skillId}/proficiency")
    public ResponseEntity<UserSkill> updateProficiency(
            @PathVariable Long userId,
            @PathVariable Long skillId,
            @RequestBody Map<String, Integer> body) {

        var user = new com.company.chatbot.entity.User();
        user.setId(userId);

        var skill = new Skill();
        skill.setId(skillId);

        UserSkill userSkill = userSkillRepository.findByUserAndSkill(user, skill)
                .orElseThrow(() -> new RuntimeException("Skill not found for user"));

        Integer newProficiency = body.get("proficiency");
        if (newProficiency != null) {
            userSkill.setProficiencyLevel(Math.min(100, Math.max(0, newProficiency)));
            userSkill.setTimesPracticed(userSkill.getTimesPracticed() + 1);
            userSkill.setLastPracticed(java.time.LocalDateTime.now());
            userSkillRepository.save(userSkill);
        }

        return ResponseEntity.ok(userSkill);
    }

    /**
     * Sync skills from RAG ontology
     */
    @PostMapping("/sync-skills")
    public ResponseEntity<Map<String, Object>> syncSkillsFromRag() {
        log.info("🔄 Manual skill sync requested");
        int synced = recommendationService.syncSkillsFromRag();

        Map<String, Object> result = new HashMap<>();
        result.put("syncedSkills", synced);
        result.put("totalSkills", skillRepository.count());
        result.put("message", "Synced " + synced + " new skills from RAG ontology");

        return ResponseEntity.ok(result);
    }

    /**
     * TEST ENDPOINT - Check if RAG connection works
     */
    @GetMapping("/test-rag")
    public ResponseEntity<Map<String, Object>> testRag() {
        Map<String, Object> result = new HashMap<>();
        try {
            String response = ragApiService.ask("What is 2+2?", 3, 50);
            result.put("success", true);
            result.put("response", response);
            result.put("message", "RAG is working!");
        } catch (Exception e) {
            result.put("success", false);
            result.put("error", e.getMessage());
            result.put("message", "RAG connection failed");
        }
        return ResponseEntity.ok(result);
    }
}