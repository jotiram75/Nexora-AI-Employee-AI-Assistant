package com.company.chatbot.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.util.List;
import java.util.Map;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class AppDataRequest {
    @JsonProperty("user_id")  // ⭐ ADD THIS - Python expects snake_case
    private String userId;

    @JsonProperty("data_type")  // ⭐ ADD THIS
    private String dataType; // "email", "meeting", "drive_file", "mixed"

    @JsonProperty("data_list")  // ⭐ ADD THIS
    private List<Map<String, Object>> dataList;
}