package com.company.chatbot.entity;

import com.fasterxml.jackson.annotation.JsonBackReference;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Entity
@Table(name = "user_skills")
@Data
@NoArgsConstructor
@AllArgsConstructor
@JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
public class UserSkill {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    @JsonBackReference("user-skills")
    private User user;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "skill_id", nullable = false)
    @JsonIgnoreProperties({"hibernateLazyInitializer", "handler", "userSkills"})
    private Skill skill;

    @Column(nullable = false)
    private Integer proficiencyLevel = 0; // 0-100 scale

    @Column(name = "times_practiced")
    private Integer timesPracticed = 0;

    @Column(name = "last_practiced")
    private LocalDateTime lastPracticed;

    @Column(name = "started_learning")
    private LocalDateTime startedLearning = LocalDateTime.now();

    @Column(name = "is_weak_area")
    private Boolean isWeakArea = false; // Identified as weakness from chat analysis
}