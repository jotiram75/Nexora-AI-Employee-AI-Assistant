package com.company.chatbot.repository;

import com.company.chatbot.entity.McpServer;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface McpServerRepository extends JpaRepository<McpServer, Long> {
    List<McpServer> findByUserIdOrUserIdIsNull(Long userId);
    List<McpServer> findByUserIdIsNull();
}
