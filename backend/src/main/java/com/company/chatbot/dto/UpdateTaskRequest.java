package com.company.chatbot.dto;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class UpdateTaskRequest {
    private Long taskId;
    private String title;
    private String description;
    private String dueDate; // ISO format or "No deadline"
    private String priority; // LOW, MEDIUM, HIGH
}