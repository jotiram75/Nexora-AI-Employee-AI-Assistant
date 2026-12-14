package com.company.chatbot.service;

import com.company.chatbot.entity.User;
import com.company.chatbot.entity.UserTask;
import com.company.chatbot.repository.UserRepository;
import com.company.chatbot.repository.UserTaskRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
@Slf4j
public class TaskService {

    private final UserTaskRepository taskRepository;
    private final UserRepository userRepository;

    @Transactional
    public UserTask createTask(Long userId, String title, String description,
                               LocalDateTime dueDate, String priority, String sourceEmailSubject) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("User not found"));

        UserTask task = new UserTask();
        task.setUser(user);
        task.setTitle(title);
        task.setDescription(description);
        task.setDueDate(dueDate);
        task.setPriority(priority != null ? priority : "MEDIUM");
        task.setSourceEmailSubject(sourceEmailSubject);
        task.setCompleted(false);

        log.info("✅ Created task '{}' for user {}", title, user.getUsername());
        return taskRepository.save(task);
    }

    public List<UserTask> getUserTasks(Long userId, Boolean completed) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("User not found"));

        if (completed == null) {
            return taskRepository.findByUserOrderByCreatedAtDesc(user);
        }

        return taskRepository.findByUserAndCompletedOrderByCreatedAtDesc(user, completed);
    }

    @Transactional
    public UserTask completeTask(Long taskId) {
        UserTask task = taskRepository.findById(taskId)
                .orElseThrow(() -> new RuntimeException("Task not found"));

        task.setCompleted(true);
        task.setCompletedAt(LocalDateTime.now());

        log.info("✅ Completed task '{}' for user {}", task.getTitle(), task.getUser().getUsername());
        return taskRepository.save(task);
    }

    @Transactional
    public void deleteTask(Long taskId) {
        UserTask task = taskRepository.findById(taskId)
                .orElseThrow(() -> new RuntimeException("Task not found"));

        log.info("🗑️ Deleted task '{}' for user {}", task.getTitle(), task.getUser().getUsername());
        taskRepository.delete(task);
    }

    public Long getTaskCount(Long userId, Boolean completed) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("User not found"));

        return taskRepository.countByUserAndCompleted(user, completed);
    }
    @Transactional
    public UserTask updateTask(Long taskId, String title, String description, 
                          LocalDateTime dueDate, String priority) {
        UserTask task = taskRepository.findById(taskId)
                .orElseThrow(() -> new RuntimeException("Task not found"));
        
        if (title != null && !title.trim().isEmpty()) {
            task.setTitle(title);
        }
        if (description != null) {
            task.setDescription(description);
        }
        if (dueDate != null) {
            task.setDueDate(dueDate);
        }
        if (priority != null && (priority.equals("LOW") || priority.equals("MEDIUM") || priority.equals("HIGH"))) {
            task.setPriority(priority);
        }
        
        log.info("✅ Updated task '{}' for user {}", task.getTitle(), task.getUser().getUsername());
        return taskRepository.save(task);
    }
}