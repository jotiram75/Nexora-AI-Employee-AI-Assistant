package com.company.chatbot.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class SuggestionRequest {
    @JsonProperty("user_id")  // Send as snake_case
    private String userId;

    private String context;

    @JsonProperty("max_suggestions")
    private Integer maxSuggestions = 5;
}