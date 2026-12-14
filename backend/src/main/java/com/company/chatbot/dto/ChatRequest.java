package com.company.chatbot.dto;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class ChatRequest {
    private String message;
    private Long userId;
    private Integer k = 5;           // Add this for RAG
    private Integer maxTokens = 150; // Add this for RAG
}