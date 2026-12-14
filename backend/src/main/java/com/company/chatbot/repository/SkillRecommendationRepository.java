package com.company.chatbot.repository;

import com.company.chatbot.entity.SkillRecommendation;
import com.company.chatbot.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.List;

@Repository
public interface SkillRecommendationRepository extends JpaRepository<SkillRecommendation, Long> {
    List<SkillRecommendation> findByUserAndIsDismissed(User user, Boolean isDismissed);
    List<SkillRecommendation> findByUserOrderByScoreDesc(User user);
    void deleteByUser(User user);
}