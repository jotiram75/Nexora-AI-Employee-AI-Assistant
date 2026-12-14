package com.company.chatbot.dto;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class CreateEventRequest {
    private Long userId;
    private String title;
    private String description;
    private String startTime;  // ISO format
    private String endTime;    // ISO format
    private String location;
    private Boolean isAllDay;
}