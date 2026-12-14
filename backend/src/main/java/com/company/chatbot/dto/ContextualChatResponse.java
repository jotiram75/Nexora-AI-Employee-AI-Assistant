package com.company.chatbot.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class ContextualChatResponse {
    private String answer;
    private String query;

    @JsonProperty("user_id")
    private String userId;

    @JsonProperty("context_used")
    private Integer contextUsed;

    @JsonProperty("time_seconds")
    private Double timeSeconds;

    @JsonProperty("has_app_data")
    private Boolean hasAppData;
}