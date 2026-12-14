package com.company.chatbot.service;

import com.company.chatbot.entity.Achievement;
import com.company.chatbot.entity.User;
import com.company.chatbot.entity.UserAchievement;
import com.company.chatbot.repository.AchievementRepository;
import com.company.chatbot.repository.UserAchievementRepository;
import com.company.chatbot.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

@Service
@RequiredArgsConstructor
@Slf4j
public class GamificationService {

    private final UserRepository userRepository;
    private final AchievementRepository achievementRepository;
    private final UserAchievementRepository userAchievementRepository;

    private static final int POINTS_PER_MESSAGE = 10;
    private static final int POINTS_PER_LEVEL = 100;

    @Transactional
    public int awardPointsForMessage(User user) {
        updateStreak(user);
        int currentPoints = user.getTotalPoints() != null ? user.getTotalPoints() : 0;
        int newPoints = currentPoints + POINTS_PER_MESSAGE;

        user.setTotalPoints(newPoints);

        int currentLevel = user.getLevel() != null ? user.getLevel() : 1;
        int newLevel = calculateLevel(newPoints);

        if (newLevel > currentLevel) {
            user.setLevel(newLevel);
            log.info("User {} leveled up to level {}", user.getUsername(), newLevel);
        }

        userRepository.save(user);
        return POINTS_PER_MESSAGE;
    }

    @Transactional
    public int awardPointsForAgentAction(User user, String topic) {
        updateStreak(user);
        if (topic != null && !topic.isBlank()) {
            recordTopic(user, topic);
        }
        int points = 15;
        int newPoints = (user.getTotalPoints() != null ? user.getTotalPoints() : 0) + points;
        user.setTotalPoints(newPoints);
        user.setLevel(Math.max(user.getLevel() != null ? user.getLevel() : 1, calculateLevel(newPoints)));
        userRepository.save(user);
        checkAndAwardAchievements(user);
        return points;
    }

    private void updateStreak(User user) {
        ZoneId zoneId;
        try {
            zoneId = (user.getTimezone() != null && !user.getTimezone().isBlank())
                    ? ZoneId.of(user.getTimezone())
                    : ZoneId.of("UTC");
        } catch (Exception e) {
            zoneId = ZoneId.of("UTC");
        }
        LocalDate today = LocalDate.now(zoneId);
        LocalDate last = user.getLastStreakDate();
        int streak = user.getStreakDays() != null ? user.getStreakDays() : 0;
        if (last == null) {
            user.setStreakDays(1);
            user.setLastStreakDate(today);
        } else if (last.equals(today.minusDays(1))) {
            user.setStreakDays(streak + 1);
            user.setLastStreakDate(today);
        } else if (!last.equals(today)) {
            user.setStreakDays(1);
            user.setLastStreakDate(today);
        }
    }

    private void recordTopic(User user, String topic) {
        String existing = user.getTopicsExplored() != null ? user.getTopicsExplored() : "";
        Set<String> topics = new LinkedHashSet<>();
        if (!existing.isBlank()) {
            Arrays.stream(existing.split(","))
                    .map(String::trim)
                    .filter(s -> !s.isEmpty())
                    .forEach(topics::add);
        }
        topics.add(topic.trim().toLowerCase());
        user.setTopicsExplored(String.join(",", topics));
    }

    private int calculateLevel(int totalPoints) {
        return (totalPoints / POINTS_PER_LEVEL) + 1;
    }

    @Transactional
    public List<Achievement> checkAndAwardAchievements(User user) {
        List<Achievement> allAchievements = achievementRepository.findAll();
        List<Achievement> newlyEarned = new ArrayList<>();

        for (Achievement achievement : allAchievements) {
            UserAchievement userAchievement = userAchievementRepository
                    .findByUserAndAchievement(user, achievement)
                    .orElseGet(() -> {
                        UserAchievement newUA = new UserAchievement();
                        newUA.setUser(user);
                        newUA.setAchievement(achievement);
                        newUA.setProgress(0);
                        newUA.setCompleted(false);
                        return newUA;
                    });

            int currentProgress = calculateProgress(user, achievement);
            userAchievement.setProgress(currentProgress);

            if (!Boolean.TRUE.equals(userAchievement.getCompleted()) && currentProgress >= achievement.getTargetValue()) {
                userAchievement.setCompleted(true);
                userAchievement.setEarnedAt(LocalDateTime.now());
                int newTotal = (user.getTotalPoints() != null ? user.getTotalPoints() : 0) + achievement.getPointsReward();
                user.setTotalPoints(newTotal);
                user.setLevel(Math.max(user.getLevel() != null ? user.getLevel() : 1, calculateLevel(newTotal)));
                userRepository.save(user);
                newlyEarned.add(achievement);
                log.info("User {} earned achievement: {}", user.getUsername(), achievement.getName());
            }

            userAchievementRepository.save(userAchievement);
        }
        return newlyEarned;
    }

    private int calculateProgress(User user, Achievement achievement) {
        return switch (achievement.getType()) {
            case MESSAGES_SENT -> user.getMessagesSent() != null ? user.getMessagesSent() : 0;
            case POINTS_EARNED -> user.getTotalPoints() != null ? user.getTotalPoints() : 0;
            case LEVEL_REACHED -> user.getLevel() != null ? user.getLevel() : 1;
            case CONSECUTIVE_DAYS -> user.getStreakDays() != null ? user.getStreakDays() : 0;
            case TOPICS_EXPLORED -> {
                String topics = user.getTopicsExplored();
                if (topics == null || topics.isBlank()) yield 0;
                yield (int) Arrays.stream(topics.split(",")).filter(s -> !s.isBlank()).count();
            }
        };
    }

    @Transactional
    public List<UserAchievement> getUserAchievements(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("User not found"));
        checkAndAwardAchievements(user);
        return userAchievementRepository.findByUser(user);
    }

    public List<UserAchievement> getCompletedAchievements(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("User not found"));
        return userAchievementRepository.findByUserAndCompleted(user, true);
    }

    public int awardPointsForEmailAnalysis(User user) {
        int points = 15; // Base points for using AI email analysis
        user.setTotalPoints(user.getTotalPoints() + points);
        userRepository.save(user);
        checkAndAwardAchievements(user);
        return points;
    }
}
