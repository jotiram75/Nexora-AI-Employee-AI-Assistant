package com.company.chatbot.config;

import com.company.chatbot.entity.Skill;
import com.company.chatbot.repository.SkillRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@Slf4j
@Order(2) // Run after DataInitializer
public class SkillDataInitializer implements CommandLineRunner {

    private final SkillRepository skillRepository;

    @Override
    public void run(String... args) {
        if (skillRepository.count() == 0) {
            log.info("Initializing default skills...");

            // Technical Skills
            createSkill("Data Analysis", "Analyze and interpret complex data sets",
                    "Technical", "Intermediate");
            createSkill("Python Programming", "Write and understand Python code",
                    "Technical", "Intermediate");
            createSkill("SQL Database Management", "Query and manage relational databases",
                    "Technical", "Intermediate");
            createSkill("Excel Advanced", "Use advanced Excel features and formulas",
                    "Technical", "Intermediate");
            createSkill("Project Management", "Plan and execute projects effectively",
                    "Technical", "Intermediate");

            // Soft Skills
            createSkill("Communication Skills", "Communicate clearly and effectively",
                    "Soft Skills", "Beginner");
            createSkill("Time Management", "Prioritize and manage time efficiently",
                    "Soft Skills", "Beginner");
            createSkill("Leadership", "Lead and motivate teams",
                    "Soft Skills", "Advanced");
            createSkill("Problem Solving", "Identify and solve complex problems",
                    "Soft Skills", "Intermediate");
            createSkill("Critical Thinking", "Analyze situations objectively",
                    "Soft Skills", "Intermediate");

            // Business Skills
            createSkill("Business Strategy", "Develop and implement business strategies",
                    "Business", "Advanced");
            createSkill("Financial Analysis", "Understand and analyze financial data",
                    "Business", "Intermediate");
            createSkill("Marketing Fundamentals", "Understand marketing principles",
                    "Business", "Beginner");
            createSkill("Customer Service", "Provide excellent customer support",
                    "Business", "Beginner");
            createSkill("Negotiation", "Negotiate effectively in business contexts",
                    "Business", "Intermediate");

            // Technology Skills
            createSkill("Cloud Computing", "Work with cloud platforms and services",
                    "Technology", "Intermediate");
            createSkill("Cybersecurity Basics", "Understand security best practices",
                    "Technology", "Beginner");
            createSkill("Artificial Intelligence", "Understand AI concepts and applications",
                    "Technology", "Advanced");
            createSkill("Web Development", "Build and maintain web applications",
                    "Technology", "Intermediate");
            createSkill("DevOps Practices", "Implement DevOps methodologies",
                    "Technology", "Advanced");

            log.info("Default skills created successfully!");
        }
    }

    private void createSkill(String name, String description, String category, String difficulty) {
        Skill skill = new Skill();
        skill.setName(name);
        skill.setDescription(description);
        skill.setCategory(category);
        skill.setDifficultyLevel(difficulty);
        skillRepository.save(skill);
    }
}