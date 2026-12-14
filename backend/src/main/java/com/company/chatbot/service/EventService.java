package com.company.chatbot.service;

import com.company.chatbot.entity.User;
import com.company.chatbot.entity.UserEvent;
import com.company.chatbot.repository.UserEventRepository;
import com.company.chatbot.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
@Slf4j
public class EventService {

    private final UserEventRepository eventRepository;
    private final UserRepository userRepository;

    @Transactional
    public UserEvent createEvent(Long userId, String title, String description,
                                 LocalDateTime startTime, LocalDateTime endTime, 
                                 String location, Boolean isAllDay) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("User not found"));
        
        UserEvent event = new UserEvent();
        event.setUser(user);
        event.setTitle(title);
        event.setDescription(description);
        event.setStartTime(startTime);
        event.setEndTime(endTime);
        event.setLocation(location);
        event.setIsAllDay(isAllDay != null ? isAllDay : false);
        
        log.info("✅ Created event '{}' for user {}", title, user.getUsername());
        return eventRepository.save(event);
    }

    public List<UserEvent> getUserEvents(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("User not found"));
        
        return eventRepository.findByUserOrderByStartTimeDesc(user);
    }

    public List<UserEvent> getUpcomingEvents(Long userId, int days) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("User not found"));
        
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime future = now.plusDays(days);
        
        return eventRepository.findByUserAndStartTimeBetween(user, now, future);
    }

    @Transactional
    public UserEvent updateEvent(Long eventId, String title, String description, 
                                String location, LocalDateTime startTime, LocalDateTime endTime) {
        UserEvent event = eventRepository.findById(eventId)
                .orElseThrow(() -> new RuntimeException("Event not found"));
        
        if (title != null && !title.trim().isEmpty()) {
            event.setTitle(title);
        }
        if (description != null) {
            event.setDescription(description);
        }
        if (location != null) {
            event.setLocation(location);
        }
        if (startTime != null) {
            event.setStartTime(startTime);
        }
        if (endTime != null) {
            event.setEndTime(endTime);
        }
        
        log.info("✅ Updated event '{}' for user {}", event.getTitle(), event.getUser().getUsername());
        return eventRepository.save(event);
    }

    @Transactional
    public void deleteEvent(Long eventId) {
        UserEvent event = eventRepository.findById(eventId)
                .orElseThrow(() -> new RuntimeException("Event not found"));
        
        log.info("🗑️ Deleted event '{}' for user {}", event.getTitle(), event.getUser().getUsername());
        eventRepository.delete(event);
    }
}