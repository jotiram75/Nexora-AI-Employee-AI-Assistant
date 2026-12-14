package com.company.chatbot.dto;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class EmailHelpResponse {
    private String summary;
    private String actionPlan;
    private List<String> suggestedQuestions;
    private List<InternalProcedure> relevantProcedures;
    private List<EmailTask> extractedTasks;  // ADD THIS LINE
    private List<EmailEvent> extractedEvents;

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class InternalProcedure {
        private String title;
        private String reference;
        private String relevance;
    }

    // ADD THIS NEW CLASS
    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class EmailTask {
        private String taskId;
        private String title;
        private String description;
        private String dueDate;
        private String priority;
    }
    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class EmailEvent {
        private String id;
        private String title;
        private String description;
        private String startTime;
        private String endTime;
        private String location;
    }
}