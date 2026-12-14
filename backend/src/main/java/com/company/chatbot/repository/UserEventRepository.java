package com.company.chatbot.repository;

import com.company.chatbot.entity.User;
import com.company.chatbot.entity.UserEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;

@Repository
public interface UserEventRepository extends JpaRepository<UserEvent, Long> {
    List<UserEvent> findByUserAndStartTimeAfterOrderByStartTimeAsc(User user, LocalDateTime after);
    List<UserEvent> findByUserOrderByStartTimeDesc(User user);
    
    @Query("SELECT e FROM UserEvent e WHERE e.user = ?1 AND e.startTime >= ?2 AND e.startTime <= ?3 ORDER BY e.startTime ASC")
    List<UserEvent> findByUserAndStartTimeBetween(User user, LocalDateTime start, LocalDateTime end);
}