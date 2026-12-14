package com.company.chatbot.repository;

import com.company.chatbot.entity.DepartmentIntegration;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface DepartmentIntegrationRepository extends JpaRepository<DepartmentIntegration, Long> {
    List<DepartmentIntegration> findByDepartment(String department);
    Optional<DepartmentIntegration> findByDepartmentAndProviderKey(String department, String providerKey);
}
