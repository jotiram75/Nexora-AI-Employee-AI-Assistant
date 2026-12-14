package com.company.chatbot.repository;

import com.company.chatbot.entity.Skill;
import com.company.chatbot.entity.User;
import com.company.chatbot.entity.UserSkill;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import java.util.List;
import java.util.Optional;

@Repository
public interface UserSkillRepository extends JpaRepository<UserSkill, Long> {
    List<UserSkill> findByUser(User user);
    List<UserSkill> findByUserAndIsWeakArea(User user, Boolean isWeakArea);
    Optional<UserSkill> findByUserAndSkill(User user, Skill skill);

    // Find skills learned by users in a specific department
    @Query("SELECT us FROM UserSkill us WHERE us.user.department = :department")
    List<UserSkill> findByDepartment(@Param("department") String department);

    // Get top skills in a department by frequency
    @Query("SELECT us.skill, COUNT(us) as cnt FROM UserSkill us " +
            "WHERE us.user.department = :department " +
            "GROUP BY us.skill ORDER BY cnt DESC")
    List<Object[]> findTopSkillsByDepartment(@Param("department") String department);
}