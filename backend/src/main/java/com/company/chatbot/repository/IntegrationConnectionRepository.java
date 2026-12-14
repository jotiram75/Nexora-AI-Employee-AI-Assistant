package com.company.chatbot.repository;

import com.company.chatbot.entity.IntegrationConnection;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface IntegrationConnectionRepository extends JpaRepository<IntegrationConnection, Long> {
    List<IntegrationConnection> findByUserId(Long userId);
    Optional<IntegrationConnection> findByUserIdAndProviderKey(Long userId, String providerKey);
    List<IntegrationConnection> findByUserIdAndStatus(Long userId, String status);
    void deleteByUserIdAndProviderKey(Long userId, String providerKey);
}
