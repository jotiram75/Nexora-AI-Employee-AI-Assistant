package com.company.chatbot.dto;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class CreateTaskRequest {
    private Long userId;
    private String title;
    private String description;
    private String dueDate; // ISO format or "No deadline"
    private String priority; // HIGH, MEDIUM, LOW
    private String sourceEmailSubject;
}