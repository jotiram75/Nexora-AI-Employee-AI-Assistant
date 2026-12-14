package com.company.chatbot.controller;

import com.company.chatbot.dto.CreateEventRequest;
import com.company.chatbot.dto.UpdateEventRequest;
import com.company.chatbot.entity.UserEvent;
import com.company.chatbot.service.EventService;
import com.company.chatbot.service.GoogleDataService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/google/calendar")
@RequiredArgsConstructor
@Slf4j
public class GoogleCalendarController {

    private final EventService eventService;
    private final GoogleDataService googleDataService;

    @PostMapping("/events")
    public ResponseEntity<?> createEvent(@RequestBody CreateEventRequest request) {
        try {
            log.info("📅 Creating local event for user: {}", request.getUserId());
            log.info("📅 Title: {}, Start: {}, End: {}", 
                    request.getTitle(), request.getStartTime(), request.getEndTime());
            
            // Parse ISO datetime strings to LocalDateTime
            LocalDateTime startTime = LocalDateTime.parse(request.getStartTime(), 
                    DateTimeFormatter.ISO_DATE_TIME);
            LocalDateTime endTime = LocalDateTime.parse(request.getEndTime(), 
                    DateTimeFormatter.ISO_DATE_TIME);
            
            UserEvent event = eventService.createEvent(
                request.getUserId(),
                request.getTitle(),
                request.getDescription(),
                startTime,
                endTime,
                request.getLocation(),
                request.getIsAllDay()
            );
            
            Map<String, Object> response = convertEventToResponse(event);
            if (googleDataService.hasGoogleConnection(request.getUserId())) {
                try {
                    GoogleDataService.SimpleEvent remote = googleDataService.createEvent(
                            request.getUserId(), request.getTitle(), request.getDescription(),
                            request.getStartTime(), request.getEndTime(), request.getLocation());
                    response.put("calendarLink", remote.calendarLink());
                    response.put("googleEventId", remote.eventId());
                } catch (Exception ex) {
                    log.warn("Two-way Google Calendar sync skipped for user {}: {}", request.getUserId(), ex.getMessage());
                }
            }
            
            log.info("✅ Event created successfully with ID: {}", event.getId());
            return ResponseEntity.ok(response);
            
        } catch (Exception e) {
            log.error("❌ Error creating event: {}", e.getMessage(), e);
            return ResponseEntity.badRequest().body(Map.of(
                "error", e.getMessage(),
                "type", e.getClass().getSimpleName()
            ));
        }
    }

    @PutMapping("/events")
    public ResponseEntity<?> updateEvent(@RequestBody UpdateEventRequest request) {
        try {
            log.info("📝 Updating event {} for user: {}", request.getEventId(), request.getUserId());
            
            LocalDateTime startTime = null;
            LocalDateTime endTime = null;
            
            if (request.getStartTime() != null && !request.getStartTime().isEmpty()) {
                startTime = LocalDateTime.parse(request.getStartTime(), DateTimeFormatter.ISO_DATE_TIME);
            }
            if (request.getEndTime() != null && !request.getEndTime().isEmpty()) {
                endTime = LocalDateTime.parse(request.getEndTime(), DateTimeFormatter.ISO_DATE_TIME);
            }
            
            UserEvent event = eventService.updateEvent(
                request.getEventId(),
                request.getTitle(),
                request.getDescription(),
                request.getLocation(),
                startTime,
                endTime
            );
            
            Map<String, Object> response = convertEventToResponse(event);
            
            log.info("✅ Event updated successfully");
            return ResponseEntity.ok(response);
            
        } catch (Exception e) {
            log.error("❌ Error updating event: {}", e.getMessage());
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }
    
    @DeleteMapping("/events/{userId}/{eventId}")
    public ResponseEntity<?> deleteEvent(@PathVariable Long userId, @PathVariable Long eventId) {
        try {
            log.info("🗑️ Deleting event {} for user: {}", eventId, userId);
            
            eventService.deleteEvent(eventId);
            
            return ResponseEntity.ok(Map.of(
                "success", true, 
                "message", "Event deleted successfully"
            ));
            
        } catch (Exception e) {
            log.error("❌ Error deleting event: {}", e.getMessage());
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @GetMapping("/events/{userId}")
    public ResponseEntity<?> getUserEvents(@PathVariable Long userId) {
        try {
            List<UserEvent> events = eventService.getUserEvents(userId);
            
            List<Map<String, Object>> response = events.stream()
                    .map(this::convertEventToResponse)
                    .collect(Collectors.toList());
            
            return ResponseEntity.ok(response);
            
        } catch (Exception e) {
            log.error("❌ Error fetching events: {}", e.getMessage());
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @GetMapping("/events/{userId}/upcoming")
    public ResponseEntity<?> getUpcomingEvents(
            @PathVariable Long userId,
            @RequestParam(defaultValue = "7") int days) {
        try {
            List<UserEvent> events = eventService.getUpcomingEvents(userId, days);
            
            List<Map<String, Object>> response = events.stream()
                    .map(this::convertEventToResponse)
                    .collect(Collectors.toList());
            
            return ResponseEntity.ok(response);
            
        } catch (Exception e) {
            log.error("❌ Error fetching upcoming events: {}", e.getMessage());
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    private Map<String, Object> convertEventToResponse(UserEvent event) {
        Map<String, Object> response = new HashMap<>();
        response.put("eventId", event.getId());
        response.put("title", event.getTitle());
        response.put("description", event.getDescription() != null ? event.getDescription() : "");
        response.put("location", event.getLocation() != null ? event.getLocation() : "");
        response.put("startTime", formatDateTime(event.getStartTime()));
        response.put("endTime", formatDateTime(event.getEndTime()));
        response.put("isAllDay", event.getIsAllDay());
        response.put("calendarLink", "#"); // No external link for local events
        return response;
    }

    private String formatDateTime(LocalDateTime dateTime) {
        if (dateTime == null) return "";
        DateTimeFormatter formatter = DateTimeFormatter.ofPattern("MMM dd, yyyy HH:mm");
        return dateTime.format(formatter);
    }
}