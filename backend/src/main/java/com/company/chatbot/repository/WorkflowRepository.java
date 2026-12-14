package com.company.chatbot.repository;

import com.company.chatbot.entity.Workflow;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface WorkflowRepository extends JpaRepository<Workflow, Long> {
    List<Workflow> findByUserIdOrderByIdDesc(Long userId);
    List<Workflow> findByEnabledTrue();
}
