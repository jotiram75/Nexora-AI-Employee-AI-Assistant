package com.company.chatbot.repository;

import com.company.chatbot.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.Optional;

@Repository
public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByUsername(String username);
    Optional<User> findByUsernameIgnoreCase(String username);
    Optional<User> findByEmail(String email);
    Optional<User> findByEmailIgnoreCase(String email);
    boolean existsByUsername(String username);
    boolean existsByUsernameIgnoreCase(String username);
    boolean existsByEmail(String email);
    boolean existsByEmailIgnoreCase(String email);
    long countByTotalPointsGreaterThan(Integer totalPoints);
    java.util.List<User> findTop10ByOrderByTotalPointsDesc();
    java.util.List<User> findTop10ByDepartmentIgnoreCaseOrderByTotalPointsDesc(String department);
    long countByDepartmentIgnoreCaseAndTotalPointsGreaterThan(String department, Integer totalPoints);
    long countByDepartmentIgnoreCase(String department);
}
