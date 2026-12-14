package com.company.chatbot.repository;

import com.company.chatbot.entity.Skill;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface SkillRepository extends JpaRepository<Skill, Long> {
    Optional<Skill> findByName(String name);
    Optional<Skill> findByNameIgnoreCase(String name);  // <-- ADDED THIS
    Optional<Skill> findByExternalId(String externalId);
    List<Skill> findByCategory(String category);
    List<Skill> findByDifficultyLevel(String difficultyLevel);
}