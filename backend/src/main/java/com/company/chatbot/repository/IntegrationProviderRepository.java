package com.company.chatbot.repository;

import com.company.chatbot.entity.IntegrationProvider;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface IntegrationProviderRepository extends JpaRepository<IntegrationProvider, Long> {
    Optional<IntegrationProvider> findByKey(String key);
    List<IntegrationProvider> findByEnabledTrueOrderByIdAsc();
}
