package com.company.chatbot.dto;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class UpdateEventRequest {
    private Long userId;
    private Long eventId;
    private String title;
    private String description;
    private String location;
    private String startTime;  // ✅ ADD THIS
    private String endTime;    // ✅ ADD THIS
}