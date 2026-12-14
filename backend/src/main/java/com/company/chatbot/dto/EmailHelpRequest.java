package com.company.chatbot.dto;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class EmailHelpRequest {
    private Long userId;
    private String emailContent;
    private String emailSubject;
    private String sender;
    private boolean isUrgent;
}