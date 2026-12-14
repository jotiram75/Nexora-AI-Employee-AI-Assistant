package com.company.chatbot.repository;

import com.company.chatbot.entity.User;
import com.company.chatbot.entity.UserTask;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.List;

@Repository
public interface UserTaskRepository extends JpaRepository<UserTask, Long> {
    List<UserTask> findByUserAndCompletedOrderByCreatedAtDesc(User user, Boolean completed);
    List<UserTask> findByUserOrderByCreatedAtDesc(User user);
    Long countByUserAndCompleted(User user, Boolean completed);
}