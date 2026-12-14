package com.company.chatbot.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class ContextualQueryRequest {
    private String query;

    @JsonProperty("user_id")  // Send as snake_case
    private String userId;

    @JsonProperty("include_app_data")
    private Boolean includeAppData = true;

    @JsonProperty("include_knowledge_base")
    private Boolean includeKnowledgeBase = true;

    @JsonProperty("max_tokens")
    private Integer maxTokens = 2000;
}