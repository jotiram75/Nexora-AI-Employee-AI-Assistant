package com.company.chatbot.controller;

import com.company.chatbot.entity.Achievement;
import com.company.chatbot.entity.User;
import com.company.chatbot.entity.UserAchievement;
import com.company.chatbot.repository.AchievementRepository;
import com.company.chatbot.repository.UserRepository;
import com.company.chatbot.service.GamificationService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/gamification")
@RequiredArgsConstructor
public class GamificationController {

    private final GamificationService gamificationService;
    private final UserRepository userRepository;
    private final AchievementRepository achievementRepository;

    @GetMapping("/users/{userId}/achievements")
    public ResponseEntity<List<UserAchievement>> getUserAchievements(@PathVariable Long userId) {
        List<UserAchievement> achievements = gamificationService.getUserAchievements(userId);
        return ResponseEntity.ok(achievements);
    }

    @GetMapping("/users/{userId}/achievements/completed")
    public ResponseEntity<List<UserAchievement>> getCompletedAchievements(@PathVariable Long userId) {
        List<UserAchievement> achievements = gamificationService.getCompletedAchievements(userId);
        return ResponseEntity.ok(achievements);
    }

    @GetMapping("/users/{userId}/stats")
    public ResponseEntity<User> getUserStats(@PathVariable Long userId) {
        return userRepository.findById(userId)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @GetMapping("/achievements")
    public ResponseEntity<List<Achievement>> getAllAchievements() {
        return ResponseEntity.ok(achievementRepository.findAll());
    }

    @PostMapping("/achievements")
    public ResponseEntity<Achievement> createAchievement(@RequestBody Achievement achievement) {
        Achievement saved = achievementRepository.save(achievement);
        return ResponseEntity.ok(saved);
    }

    @GetMapping("/leaderboard")
    public ResponseEntity<java.util.Map<String, Object>> getLeaderboard(
            @RequestParam(required = false) Long userId,
            @RequestParam(required = false) String department) {
        boolean hasDept = department != null && !department.isBlank();
        List<User> top10 = hasDept
                ? userRepository.findTop10ByDepartmentIgnoreCaseOrderByTotalPointsDesc(department)
                : userRepository.findTop10ByOrderByTotalPointsDesc();

        long totalUsers = hasDept
                ? userRepository.countByDepartmentIgnoreCase(department)
                : userRepository.count();

        Long myRank = null;
        Integer myPoints = null;
        if (userId != null) {
            User me = userRepository.findById(userId).orElse(null);
            if (me != null) {
                myPoints = me.getTotalPoints() != null ? me.getTotalPoints() : 0;
                long ahead = hasDept
                        ? userRepository.countByDepartmentIgnoreCaseAndTotalPointsGreaterThan(department, myPoints)
                        : userRepository.countByTotalPointsGreaterThan(myPoints);
                myRank = ahead + 1;
            }
        }

        java.util.Map<String, Object> body = new java.util.LinkedHashMap<>();
        body.put("top10", top10);
        body.put("myRank", myRank);
        body.put("myPoints", myPoints);
        body.put("totalUsers", totalUsers);
        return ResponseEntity.ok(body);
    }
}
