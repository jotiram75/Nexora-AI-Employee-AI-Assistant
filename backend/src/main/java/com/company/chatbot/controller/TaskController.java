package com.company.chatbot.controller;

import com.company.chatbot.dto.CreateTaskRequest;
import com.company.chatbot.dto.UpdateTaskRequest;
import com.company.chatbot.entity.UserTask;
import com.company.chatbot.service.TaskService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.time.format.DateTimeFormatter;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/tasks")
@RequiredArgsConstructor
@Slf4j
public class TaskController {

    private final TaskService taskService;

    @PostMapping
    public ResponseEntity<?> createTask(@RequestBody CreateTaskRequest request) {
        try {
            log.info("📝 Creating task for user: {}", request.getUserId());

            LocalDateTime dueDate = null;
            if (request.getDueDate() != null && !request.getDueDate().equalsIgnoreCase("No deadline")) {
                try {
                    dueDate = LocalDateTime.parse(request.getDueDate(), DateTimeFormatter.ISO_DATE_TIME);
                } catch (Exception e) {
                    log.warn("Could not parse due date: {}", request.getDueDate());
                }
            }

            UserTask task = taskService.createTask(
                    request.getUserId(),
                    request.getTitle(),
                    request.getDescription(),
                    dueDate,
                    request.getPriority(),
                    request.getSourceEmailSubject()
            );

            return ResponseEntity.ok(task);
        } catch (Exception e) {
            log.error("❌ Error creating task: {}", e.getMessage());
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @GetMapping("/{userId}")
    public ResponseEntity<?> getUserTasks(
            @PathVariable Long userId,
            @RequestParam(required = false) Boolean completed,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String priority,
            @RequestParam(required = false) String dueBefore,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        try {
            Boolean effectiveCompleted = completed;
            if (effectiveCompleted == null && status != null) {
                if ("done".equalsIgnoreCase(status) || "completed".equalsIgnoreCase(status)) effectiveCompleted = true;
                else if ("open".equalsIgnoreCase(status) || "pending".equalsIgnoreCase(status)) effectiveCompleted = false;
            }
            List<UserTask> tasks = taskService.getUserTasks(userId, effectiveCompleted);
            LocalDateTime dueLimit = (dueBefore != null && !dueBefore.isBlank())
                    ? LocalDateTime.parse(dueBefore, DateTimeFormatter.ISO_DATE_TIME)
                    : null;

            List<UserTask> filtered = tasks.stream()
                    .filter(t -> priority == null || priority.isBlank() || priority.equalsIgnoreCase(t.getPriority()))
                    .filter(t -> dueLimit == null || (t.getDueDate() != null && !t.getDueDate().isAfter(dueLimit)))
                    .toList();

            int start = Math.min(page * size, filtered.size());
            int end = Math.min(start + size, filtered.size());
            return ResponseEntity.ok(filtered.subList(start, end));
        } catch (Exception e) {
            log.error("❌ Error fetching tasks: {}", e.getMessage());
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @PostMapping("/{taskId}/complete")
    public ResponseEntity<?> completeTask(@PathVariable Long taskId) {
        try {
            UserTask task = taskService.completeTask(taskId);
            return ResponseEntity.ok(task);
        } catch (Exception e) {
            log.error("❌ Error completing task: {}", e.getMessage());
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @DeleteMapping("/{taskId}")
    public ResponseEntity<?> deleteTask(@PathVariable Long taskId) {
        try {
            taskService.deleteTask(taskId);
            return ResponseEntity.ok(Map.of("success", true, "message", "Task deleted"));
        } catch (Exception e) {
            log.error("❌ Error deleting task: {}", e.getMessage());
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @GetMapping("/{userId}/count")
    public ResponseEntity<?> getTaskCount(
            @PathVariable Long userId,
            @RequestParam(required = false) Boolean completed) {
        try {
            Long count = taskService.getTaskCount(userId, completed);
            return ResponseEntity.ok(Map.of("count", count));
        } catch (Exception e) {
            log.error("❌ Error counting tasks: {}", e.getMessage());
            return ResponseEntity.badRequest().body(Map.of("error", 0));
        }
    }
    @PutMapping("/{taskId}")
    public ResponseEntity<?> updateTask(@PathVariable Long taskId, @RequestBody UpdateTaskRequest request) {
        try {
            log.info("📝 Updating task: {}", taskId);
            
            LocalDateTime dueDate = null;
            if (request.getDueDate() != null && !request.getDueDate().isEmpty() 
                    && !request.getDueDate().equalsIgnoreCase("No deadline")) {
                try {
                    dueDate = LocalDateTime.parse(request.getDueDate(), DateTimeFormatter.ISO_DATE_TIME);
                } catch (Exception e) {
                    log.warn("Could not parse due date: {}", request.getDueDate());
                }
            }
            
            UserTask task = taskService.updateTask(
                taskId,
                request.getTitle(),
                request.getDescription(),
                dueDate,
                request.getPriority()
            );
            
            log.info("✅ Task updated successfully");
            return ResponseEntity.ok(task);
        } catch (Exception e) {
            log.error("❌ Error updating task: {}", e.getMessage());
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }
}