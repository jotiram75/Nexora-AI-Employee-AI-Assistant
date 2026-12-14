package com.company.chatbot.service;

import com.company.chatbot.entity.ChatMessage;
import com.company.chatbot.entity.User;
import com.company.chatbot.repository.ChatMessageRepository;
import com.company.chatbot.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.regex.Matcher;
import java.util.regex.Pattern;
import com.company.chatbot.dto.*;
import com.company.chatbot.service.GoogleDataService;
import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class ChatService {

    private final RagApiService ragApiService;
    private final GoogleDataService googleDataService;
    private final ChatMessageRepository chatMessageRepository;
    private final UserRepository userRepository;
    private final GamificationService gamificationService;

    @Transactional
    public ChatResponse processMessage(ChatRequest request) {
        long startTime = System.currentTimeMillis();

        // Find user
        // Find user - CONVERT userId FROM REQUEST
        Long userId;
        try {
            userId = Long.parseLong(request.getUserId().toString());
        } catch (NumberFormatException e) {
            throw new RuntimeException("Invalid user ID format");
        }

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("User not found"));

        String botResponse;

        // Check if user has Google connected for contextual responses
        boolean hasGoogleConnected = checkGoogleConnection(user.getId());

        if (hasGoogleConnected && shouldUseContextual(request.getMessage())) {
            // Use enhanced contextual asking
            ContextualQueryRequest contextualRequest = new ContextualQueryRequest();
            contextualRequest.setQuery(request.getMessage());
            contextualRequest.setUserId(user.getId().toString());
            contextualRequest.setIncludeAppData(true);
            contextualRequest.setIncludeKnowledgeBase(true);
            contextualRequest.setMaxTokens(request.getMaxTokens() != null ? request.getMaxTokens() : 200);

            ContextualChatResponse contextualResponse = ragApiService.askContextual(contextualRequest);
            botResponse = contextualResponse.getAnswer();

            // Sync recent app data if needed
            syncRecentAppData(user.getId());
        } else {
            // Use regular RAG
            botResponse = ragApiService.ask(
                    request.getMessage(),
                    request.getK() != null ? request.getK() : 5,
                    request.getMaxTokens() != null ? request.getMaxTokens() : 200
            );
        }

        // Calculate response time
        long responseTime = System.currentTimeMillis() - startTime;

        // Award points
        int pointsEarned = gamificationService.awardPointsForMessage(user);

        // Save chat message
        ChatMessage chatMessage = new ChatMessage();
        chatMessage.setUser(user);
        chatMessage.setUserMessage(request.getMessage());
        chatMessage.setBotResponse(botResponse);
        chatMessage.setResponseTimeMs(responseTime);
        chatMessage.setPointsEarned(pointsEarned);

        chatMessage = chatMessageRepository.save(chatMessage);

        // Update user statistics
        user.setMessagesSent(user.getMessagesSent() + 1);
        userRepository.save(user);

        // Check for achievement progress
        gamificationService.checkAndAwardAchievements(user);

        log.info("Message processed for user {} in {}ms", user.getUsername(), responseTime);

        return new ChatResponse(botResponse, chatMessage.getId(), pointsEarned, responseTime);
    }

    // NEW METHOD: Sync recent app data
    private void syncRecentAppData(Long userId) {
        try {
            // Check if we have recent Google data
            if (googleDataService != null && googleDataService.hasGoogleConnection(userId)) {
                // Get critical digest (emails and meetings)
                GoogleDataService.CriticalDigest digest = googleDataService.getCriticalDigest(userId);

                // Prepare app data for indexing
                List<Map<String, Object>> appDataList = new ArrayList<>();

                // Add emails
                if (digest.emails() != null) {
                    for (GoogleDataService.SimpleEmail email : digest.emails()) {
                        Map<String, Object> emailData = new HashMap<>();
                        emailData.put("id", "email_" + System.currentTimeMillis());
                        emailData.put("subject", email.subject());
                        emailData.put("sender", email.sender());
                        emailData.put("date", email.date());
                        emailData.put("content", "Email: " + email.subject() + " from " + email.sender());
                        emailData.put("is_urgent", email.isUrgent());
                        emailData.put("view_link", email.viewLink());
                        emailData.put("user_id", userId.toString());
                        appDataList.add(emailData);
                    }
                }

                // Add meetings
                if (digest.meetings() != null) {
                    for (GoogleDataService.SimpleMeeting meeting : digest.meetings()) {
                        Map<String, Object> meetingData = new HashMap<>();
                        meetingData.put("id", "meeting_" + System.currentTimeMillis());
                        meetingData.put("title", meeting.title());
                        meetingData.put("time", meeting.time());
                        meetingData.put("description", meeting.description());
                        meetingData.put("meet_link", meeting.meetLink());
                        meetingData.put("starting_soon", meeting.startingSoon());
                        meetingData.put("user_id", userId.toString());
                        appDataList.add(meetingData);
                    }
                }

                // Index to RAG system
                if (!appDataList.isEmpty()) {
                    AppDataRequest appDataRequest = new AppDataRequest();
                    appDataRequest.setUserId(userId.toString());
                    appDataRequest.setDataType("mixed");
                    appDataRequest.setDataList(appDataList);

                    ragApiService.indexAppData(appDataRequest);
                    log.info("📥 Synced {} app data items for user {}", appDataList.size(), userId);
                }
            }
        } catch (Exception e) {
            log.error("❌ Error syncing app data for user {}: {}", userId, e.getMessage());
        }
    }


    // NEW METHOD: Check if should use contextual responses
    private boolean shouldUseContextual(String message) {
        String lowerMessage = message.toLowerCase();

        // Keywords that indicate personal/app data questions
        List<String> contextualKeywords = Arrays.asList(
                "my", "me", "i", "mine",
                "email", "emails", "gmail",
                "meeting", "meetings", "calendar",
                "schedule", "agenda",
                "file", "files", "document", "drive",
                "recent", "today", "yesterday", "this week",
                "urgent", "important", "priority"
        );

        // Check if message contains contextual keywords
        for (String keyword : contextualKeywords) {
            if (lowerMessage.contains(" " + keyword + " ") ||
                    lowerMessage.startsWith(keyword + " ") ||
                    lowerMessage.endsWith(" " + keyword)) {
                return true;
            }
        }

        return false;
    }

    // NEW METHOD: Check Google connection
    private boolean checkGoogleConnection(Long userId) {
        try {
            // Check if user has Google tokens
            return googleDataService != null && googleDataService.hasGoogleConnection(userId);
        } catch (Exception e) {
            return false;
        }
    }

    // NEW METHOD: Get contextual suggestions
    public SuggestionResponse getContextualSuggestions(Long userId, String context) {
        try {
            SuggestionRequest request = new SuggestionRequest();
            request.setUserId(userId.toString());
            request.setContext(context);
            request.setMaxSuggestions(5);

            return ragApiService.getSuggestions(request);
        } catch (Exception e) {
            log.error("Error getting suggestions for user {}: {}", userId, e.getMessage());
            return new SuggestionResponse(
                    Arrays.asList(
                            "What are my upcoming meetings?",
                            "Show me urgent emails",
                            "Help me with email responses"
                    ),
                    "error",
                    userId.toString(),
                    0
            );
        }
    }

    public List<ChatMessage> getChatHistory(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("User not found"));
        return chatMessageRepository.findByUserOrderByCreatedAtDesc(user);
    }

    public List<ChatMessage> getRecentChatHistory(Long userId, int limit) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("User not found"));
        return chatMessageRepository.findTop10ByUserOrderByCreatedAtDesc(user);
    }

    @Transactional
    public EmailHelpResponse processEmailHelp(EmailHelpRequest request) {
        User user = userRepository.findById(request.getUserId())
                .orElseThrow(() -> new RuntimeException("User not found"));

        String contextPrompt = buildEmailContextPrompt(request, user);
        String ragResponse = ragApiService.ask(contextPrompt, 10, 2000);
        EmailHelpResponse response = parseRagResponse(ragResponse, request, user);


        // Award 5 points directly without achievement checks
        user.setTotalPoints(user.getTotalPoints() + 5);

        // Update user stats
        user.setMessagesSent(user.getMessagesSent() + 1);
        userRepository.save(user);

        log.info("Email help processed for user {} (+5 points): {}", user.getUsername(), request.getEmailSubject());

        return response;
    }

    private String buildEmailContextPrompt(EmailHelpRequest request, User user) {
        return String.format(
                "ANALYZE THIS EMAIL AND PROVIDE A STRUCTURED RESPONSE:\n\n" +
                        "USER: %s (%s Department)\n" +
                        "COMPANY: TECHNOVA CORPORATION\n" +
                        "EMAIL SUBJECT: %s\n" +
                        "SENDER: %s\n" +
                        "URGENT: %s\n" +
                        "EMAIL CONTENT: %s\n\n" +

                        "BASED ON THE EMAIL CONTENT ABOVE, PLEASE PROVIDE:\n\n" +

                        "## Summary\n" +
                        "Write a concise 2-3 sentence summary of what this email is about.\n\n" +

                        "## Action Plan\n" +
                        "List 3-5 specific, actionable steps the user should take. Use bullet points starting with •\n\n" +

                        "## Suggested Questions\n" +
                        "Generate 3-5 relevant questions that the user might want to ask about this email which answers can be retrieved from the TECHNOVA CORPORATION in your database or about any technical skills required to handle the content of the email.\n" +
                        "The questions should be REAL QUESTIONS about all of this :\n" +
                        "1. Company policies at TECHNOVA CORPORATION (always include 'TECHNOVA CORPORATION' in the question)\n" +
                        "2. Technical skills or tools needed to handle this\n" +
                        "3. Specific requirements or procedures mentioned\n" +
                        "\n" +
                        "EXAMPLES OF GOOD QUESTIONS:\n" +
                        "- What is the authentication policy at TECHNOVA CORPORATION?\n" +
                        "- How do I access the security policy documents at TECHNOVA CORPORATION?\n" +
                        "- What software should I use to review these security updates?\n" +
                        "- Who should I contact about implementing these security changes?\n" +
                        "- What are the deadlines for complying with this policy update?\n" +
                        "\n" +
                        "DO NOT copy these examples. Create NEW questions specific to this email.\n" +
                        "Format each question on a new line starting with -\n\n" +

                        "## Tasks\n" +
                        "Extract actionable tasks from this email. For each task provide:\n" +
                        "- TASK: [Short title 3-5 words]\n" +
                        "- DESC: [Brief description]\n" +
                        "- DUE: [Estimated due date or 'No deadline']\n" +
                        "- PRIORITY: [HIGH/MEDIUM/LOW]\n" +
                        "\n" +
                        "Only extract clear, actionable tasks (like 'Review document', 'Attend meeting', 'Submit report').\n" +
                        "Skip vague items. Provide 1-3 tasks maximum.\n\n" +

                        "## Events\n" +
                        "EXTRACT ANY EVENTS, MEETINGS, OR APPOINTMENTS MENTIONED IN THIS EMAIL. \n" +
                        "IMPORTANT: This email is about an event, so you MUST extract event details!\n" +
                        "For each event provide:\n" +
                        "- EVENT: [Event title]\n" +
                        "- DESC: [Brief description]\n" +
                        "- START: [Start date and time. Try to extract from text like 'on Monday', 'at 2pm', etc.]\n" +
                        "- END: [End date and time]\n" +
                        "- LOCATION: [Location]\n" +
                        "\n" +
                        "EXAMPLE FOR THIS EMAIL:\n" +
                        "- EVENT: Tech Innovation Workshop\n" +
                        "- DESC: Workshop about latest tech innovations with networking\n" +
                        "- START: [Extract date/time from email]\n" +
                        "- END: [Extract date/time from email]\n" +
                        "- LOCATION: [Extract location from email]\n" +
                        "\n" +
                        "Provide 1-2 events maximum.\n\n" +


                        "## Relevant Procedures\n" +
                        "List any relevant internal procedures from TECHNOVA CORPORATION.\n" +
                        "Format each as: - [Procedure Name] - [Reference Code] - [Why it's relevant]\n\n" +

                        "IMPORTANT: For questions about company policies, ALWAYS include 'TECHNOVA CORPORATION' in the question text.",
                user.getFullName(),
                user.getDepartment(),
                request.getEmailSubject(),
                request.getSender(),
                request.isUrgent() ? "YES" : "NO",
                request.getEmailContent()
        );
    }

    private EmailHelpResponse parseRagResponse(String ragResponse, EmailHelpRequest request, User user) {
        EmailHelpResponse response = new EmailHelpResponse();
        List<String> questions = new ArrayList<>();
        List<EmailHelpResponse.InternalProcedure> procedures = new ArrayList<>();
        List<EmailHelpResponse.EmailTask> tasks = new ArrayList<>();
        List<EmailHelpResponse.EmailEvent> events = new ArrayList<>();
        // Set default values
        response.setSummary("");
        response.setActionPlan("");

        String[] lines = ragResponse.split("\n");
        StringBuilder currentContent = new StringBuilder();
        String currentSection = "";

        for (String line : lines) {
            line = line.trim();

            // Handle different section headers
            if (line.startsWith("SUMMARY:") || line.startsWith("## Summary") || line.startsWith("**Summary**") ||
                    line.startsWith("Summary:") || line.startsWith("**Summary:**")) {
                if (!currentSection.isEmpty() && currentContent.length() > 0) {
                    setSectionContent(response, currentSection, currentContent.toString());
                }
                currentSection = "summary";
                currentContent = new StringBuilder();
                String content = extractContentAfterHeader(line, "SUMMARY:", "## Summary", "**Summary**", "Summary:", "**Summary:**");
                if (!content.isEmpty()) {
                    currentContent.append(content);
                }
            } else if (line.startsWith("ACTION_PLAN:") || line.startsWith("ACTION PLAN:") ||
                    line.startsWith("## Action Plan") || line.startsWith("**Action Plan**") ||
                    line.startsWith("## Action") || line.startsWith("**Action**") ||
                    line.startsWith("Action Plan:") || line.startsWith("**Action Plan:**") ||
                    line.startsWith("## Recommended Actions") || line.startsWith("**Recommended Actions**")) {
                if (!currentSection.isEmpty() && currentContent.length() > 0) {
                    setSectionContent(response, currentSection, currentContent.toString());
                }
                currentSection = "action";
                currentContent = new StringBuilder();
                String content = extractContentAfterHeader(line, "ACTION_PLAN:", "ACTION PLAN:", "## Action Plan",
                        "**Action Plan**", "## Action", "**Action**", "Action Plan:", "**Action Plan:**",
                        "## Recommended Actions", "**Recommended Actions**");
                if (!content.isEmpty()) {
                    currentContent.append(content);
                }
            } else if (line.startsWith("QUESTIONS:") || line.startsWith("## Questions") || line.startsWith("**Questions**") ||
                    line.startsWith("Questions:") || line.startsWith("**Questions:**") ||
                    line.startsWith("## Suggested Questions") || line.startsWith("**Suggested Questions**") ||
                    line.startsWith("## SUGGESTED QUESTIONS")) {
                if (!currentSection.isEmpty() && currentContent.length() > 0) {
                    setSectionContent(response, currentSection, currentContent.toString());
                }
                currentSection = "questions";
                currentContent = new StringBuilder();
            } else if (line.startsWith("PROCEDURES:") || line.startsWith("## Procedures") || line.startsWith("**Procedures**") ||
                    line.startsWith("Procedures:") || line.startsWith("**Procedures:**") ||
                    line.startsWith("## Relevant Procedures") || line.startsWith("**Relevant Procedures**")) {
                if (!currentSection.isEmpty() && currentContent.length() > 0) {
                    setSectionContent(response, currentSection, currentContent.toString());
                }
                currentSection = "procedures";
                currentContent = new StringBuilder();
            } else if (currentSection.equals("questions") && (line.startsWith("- ") || line.startsWith("* ") || line.startsWith("• ") ||
                    (line.length() > 0 && Character.isDigit(line.charAt(0)) && line.contains(".")))) {
                // Handle different question formats: bullet points or numbered lists
                String question = extractQuestion(line);
                if (!question.isEmpty() && !question.equals("-") && !question.equals("*") && !question.equals("•") &&
                        !question.toLowerCase().contains("action") && !question.toLowerCase().contains("plan") &&
                        !question.toLowerCase().contains("review") && !question.toLowerCase().contains("confirm") &&
                        !question.toLowerCase().contains("prepare")) {
                    // Ensure it's actually a question (ends with ? or starts with question words)
                    if (!question.endsWith("?")) {
                        question = question + "?";
                    }
                    questions.add(question);
                }
            } else if (currentSection.equals("procedures") && (line.startsWith("- ") || line.startsWith("* ") || line.startsWith("• "))) {
                String procedureLine = line.substring(2).trim();
                String[] parts = procedureLine.split(" - ");
                if (parts.length >= 3) {
                    procedures.add(new EmailHelpResponse.InternalProcedure(
                            parts[0].trim(),
                            parts[1].trim(),
                            parts[2].trim()
                    ));
                } else if (parts.length == 2) {
                    procedures.add(new EmailHelpResponse.InternalProcedure(
                            parts[0].trim(),
                            parts[1].trim(),
                            "Relevant to this email at TECHNOVA CORPORATION"
                    ));
                } else if (parts.length == 1 && !procedureLine.isEmpty()) {
                    procedures.add(new EmailHelpResponse.InternalProcedure(
                            procedureLine,
                            "N/A",
                            "Relevant to this email at TECHNOVA CORPORATION"
                    ));
                }
            } else if (!currentSection.isEmpty() && !line.isEmpty() &&
                    !line.startsWith("#") && !line.startsWith("**") && !line.startsWith("##") &&
                    !line.startsWith("---") && !line.startsWith("___") && !line.startsWith("===")) {
                // Append to current section content (skip markdown headers and separators)
                if (currentContent.length() > 0 && !currentContent.toString().endsWith(" ")) {
                    currentContent.append(" ");
                }
                currentContent.append(line);
            }
        }

        // Don't forget to set the last section
        if (!currentSection.isEmpty() && currentContent.length() > 0) {
            setSectionContent(response, currentSection, currentContent.toString());
        }
        // Parse tasks section
        String[] sections = ragResponse.split("## Tasks|## TASKS|\\*\\*Tasks\\*\\*");
        if (sections.length > 1) {
            String tasksSection = sections[1].split("##")[0]; // Get content until next section
            String[] taskLines = tasksSection.split("\n");

            String currentTaskTitle = null;
            String currentTaskDesc = null;
            String currentTaskDue = null;
            String currentTaskPriority = "MEDIUM";

            for (String line : taskLines) {
                line = line.trim();

                if (line.startsWith("- TASK:") || line.startsWith("TASK:")) {
                    // Save previous task if exists
                    if (currentTaskTitle != null) {
                        tasks.add(new EmailHelpResponse.EmailTask(
                                java.util.UUID.randomUUID().toString(),
                                currentTaskTitle,
                                currentTaskDesc != null ? currentTaskDesc : "No description",
                                currentTaskDue != null ? currentTaskDue : "No deadline",
                                currentTaskPriority
                        ));
                    }

                    // Start new task
                    currentTaskTitle = line.replace("- TASK:", "").replace("TASK:", "").trim();
                    currentTaskDesc = null;
                    currentTaskDue = null;
                    currentTaskPriority = "MEDIUM";
                } else if (line.startsWith("- DESC:") || line.startsWith("DESC:")) {
                    currentTaskDesc = line.replace("- DESC:", "").replace("DESC:", "").trim();
                } else if (line.startsWith("- DUE:") || line.startsWith("DUE:")) {
                    currentTaskDue = line.replace("- DUE:", "").replace("DUE:", "").trim();
                } else if (line.startsWith("- PRIORITY:") || line.startsWith("PRIORITY:")) {
                    currentTaskPriority = line.replace("- PRIORITY:", "").replace("PRIORITY:", "").trim().toUpperCase();
                    if (!currentTaskPriority.equals("HIGH") && !currentTaskPriority.equals("MEDIUM") && !currentTaskPriority.equals("LOW")) {
                        currentTaskPriority = "MEDIUM";
                    }
                }
            }

            // Don't forget the last task
            if (currentTaskTitle != null) {
                tasks.add(new EmailHelpResponse.EmailTask(
                        java.util.UUID.randomUUID().toString(),
                        currentTaskTitle,
                        currentTaskDesc != null ? currentTaskDesc : "No description",
                        currentTaskDue != null ? currentTaskDue : "No deadline",
                        currentTaskPriority
                ));
            }
        }
        String[] eventSections = ragResponse.split("## Events|## EVENTS|\\*\\*Events\\*\\*");
            if (eventSections.length > 1) {
                String eventsSection = eventSections[1].split("##")[0];
                String[] eventLines = eventsSection.split("\n");
                
                String currentEventTitle = null;
                String currentEventDesc = null;
                String currentEventStart = null;
                String currentEventEnd = null;
                String currentEventLocation = null;
                
                for (String line : eventLines) {
                    line = line.trim();
                    
                    if (line.startsWith("- EVENT:") || line.startsWith("EVENT:")) {
                        if (currentEventTitle != null) {
                            events.add(new EmailHelpResponse.EmailEvent(
                                java.util.UUID.randomUUID().toString(),
                                currentEventTitle,
                                currentEventDesc != null ? currentEventDesc : "No description",
                                currentEventStart != null ? currentEventStart : "No start time",
                                currentEventEnd != null ? currentEventEnd : "No end time",
                                currentEventLocation != null ? currentEventLocation : "No location"
                            ));
                        }
                        
                        currentEventTitle = line.replace("- EVENT:", "").replace("EVENT:", "").trim();
                        currentEventDesc = null;
                        currentEventStart = null;
                        currentEventEnd = null;
                        currentEventLocation = null;
                    } else if (line.startsWith("- DESC:") || line.startsWith("DESC:")) {
                        currentEventDesc = line.replace("- DESC:", "").replace("DESC:", "").trim();
                    } else if (line.startsWith("- START:") || line.startsWith("START:")) {
                        currentEventStart = line.replace("- START:", "").replace("START:", "").trim();
                    } else if (line.startsWith("- END:") || line.startsWith("END:")) {
                        currentEventEnd = line.replace("- END:", "").replace("END:", "").trim();
                    } else if (line.startsWith("- LOCATION:") || line.startsWith("LOCATION:")) {
                        currentEventLocation = line.replace("- LOCATION:", "").replace("LOCATION:", "").trim();
                    }
                }
                
                if (currentEventTitle != null) {
                    events.add(new EmailHelpResponse.EmailEvent(
                        java.util.UUID.randomUUID().toString(),
                        currentEventTitle,
                        currentEventDesc != null ? currentEventDesc : "No description",
                        currentEventStart != null ? currentEventStart : "No start time",
                        currentEventEnd != null ? currentEventEnd : "No end time",
                        currentEventLocation != null ? currentEventLocation : "No location"
                    ));
                }
            }

        // If RAG didn't provide proper questions, generate intelligent ones
        if (questions.isEmpty() || questions.size() < 3) {
            questions = generateIntelligentQuestions(request, user, ragResponse);
        }

        // Clean up questions - remove any that look like action items
        questions = filterOutActionItems(questions);

        // Ensure we have 3-5 good questions
        if (questions.size() > 5) {
            questions = questions.subList(0, 5);
        }

        // Ensure we have at least some content
        if (response.getSummary() == null || response.getSummary().isEmpty()) {
            response.setSummary("This email is about '" + request.getEmailSubject() +
                    "' from " + request.getSender() + ". It appears to be regarding an internal matter at TECHNOBA CORPORATION.");
        }

        if (response.getActionPlan() == null || response.getActionPlan().isEmpty()) {
            response.setActionPlan("• Review the email details thoroughly\n" +
                    "• Identify any required actions or responses\n" +
                    "• Follow up with relevant stakeholders at TECHNOBA CORPORATION");
        }

        response.setSuggestedQuestions(questions);
        response.setRelevantProcedures(procedures);
        response.setExtractedTasks(tasks);
        response.setExtractedEvents(events);

        return response;
    }

    private List<String> generateIntelligentQuestions(EmailHelpRequest request, User user, String ragResponse) {
        List<String> questions = new ArrayList<>();
        Set<String> questionTypes = new HashSet<>();

        String emailContent = request.getEmailContent().toLowerCase();
        String subject = request.getEmailSubject().toLowerCase();
        String department = user.getDepartment();

        // Analyze email content for key topics
        boolean hasMeeting = emailContent.contains("meeting") || subject.contains("meeting") || emailContent.contains("zoom") || emailContent.contains("teams") || emailContent.contains("google meet");
        boolean hasPromotion = emailContent.contains("promotion") || subject.contains("promotion") || emailContent.contains("advancement") || emailContent.contains("career");
        boolean hasTraining = emailContent.contains("training") || subject.contains("training") || emailContent.contains("workshop") || emailContent.contains("session");
        boolean hasReport = emailContent.contains("report") || subject.contains("report") || emailContent.contains("data") || emailContent.contains("analysis");
        boolean hasDeadline = emailContent.contains("deadline") || emailContent.contains("due") || emailContent.contains("by ") || emailContent.contains("date:");
        boolean hasBudget = emailContent.contains("budget") || emailContent.contains("cost") || emailContent.contains("expense") || emailContent.contains("financial");
        boolean hasTechnical = emailContent.contains("technical") || emailContent.contains("software") || emailContent.contains("tool") || emailContent.contains("system");
        boolean hasPolicy = emailContent.contains("policy") || emailContent.contains("procedure") || emailContent.contains("guideline") || emailContent.contains("protocol");

        // Generate questions based on detected topics

        // 1. Company Policy Questions (always include company name)
        if (hasPolicy || hasPromotion || hasTraining) {
            questions.add("What are the promotion policies at TECHNOBA CORPORATION?");
            questionTypes.add("policy");
        }

        if (hasTraining) {
            questions.add("What is the training approval process at TECHNOBA CORPORATION?");
            questionTypes.add("policy");
        }

        if (hasBudget) {
            questions.add("What is the expense approval policy at TECHNOBA CORPORATION?");
            questionTypes.add("policy");
        }

        // 2. Technical Questions
        if (hasMeeting) {
            questions.add("How do I join a meeting on Google Meet?");
            questionTypes.add("technical");
        }

        if (hasTechnical) {
            questions.add("What software tools are recommended at TECHNOBA CORPORATION for this type of task?");
            questionTypes.add("technical");
        }

        if (hasReport) {
            questions.add("What reporting templates should I use at TECHNOBA CORPORATION?");
            questionTypes.add("technical");
        }

        // 3. Department-specific questions
        if ("Engineering".equalsIgnoreCase(department) && hasTechnical) {
            questions.add("What are the coding standards at TECHNOBA CORPORATION?");
            questionTypes.add("policy");
        }

        if ("Sales".equalsIgnoreCase(department) && (hasPromotion || hasTraining)) {
            questions.add("What are the sales commission policies at TECHNOBA CORPORATION?");
            questionTypes.add("policy");
        }

        if ("HR".equalsIgnoreCase(department)) {
            questions.add("What are the HR compliance requirements at TECHNOBA CORPORATION?");
            questionTypes.add("policy");
        }

        // 4. General questions
        if (hasDeadline) {
            questions.add("What is the deadline for responding to this email?");
            questionTypes.add("general");
        }

        questions.add("Who should I contact for clarification about this at TECHNOBA CORPORATION?");
        questionTypes.add("general");

        questions.add("What documentation is required for this process at TECHNOBA CORPORATION?");
        questionTypes.add("general");

        // 5. Safety questions (always good to have)
        if (!questionTypes.contains("policy")) {
            questions.add("What relevant company policies at TECHNOBA CORPORATION apply to this situation?");
        }

        if (!questionTypes.contains("technical")) {
            questions.add("What technical skills might be needed to handle this email effectively?");
        }

        // Ensure questions end with question marks
        for (int i = 0; i < questions.size(); i++) {
            String q = questions.get(i);
            if (!q.endsWith("?")) {
                questions.set(i, q + "?");
            }
        }

        return questions;
    }

    private List<String> filterOutActionItems(List<String> questions) {
        List<String> filtered = new ArrayList<>();
        for (String question : questions) {
            String qLower = question.toLowerCase();
            // Skip items that look like action items, not questions
            if (!qLower.contains("review ") && !qLower.contains("confirm ") &&
                    !qLower.contains("prepare ") && !qLower.contains("check ") &&
                    !qLower.contains("follow ") && !qLower.contains("ensure ") &&
                    !qLower.startsWith("•") && !qLower.startsWith("-") && !qLower.startsWith("*")) {
                filtered.add(question);
            }
        }
        return filtered;
    }

    private String extractContentAfterHeader(String line, String... headers) {
        for (String header : headers) {
            if (line.startsWith(header)) {
                return line.substring(header.length()).trim();
            }
        }
        return "";
    }

    private String extractQuestion(String line) {
        // Remove bullet points or numbering
        if (line.startsWith("- ") || line.startsWith("* ") || line.startsWith("• ")) {
            return line.substring(2).trim();
        }
        // Handle numbered lists like "1. Question", "2. Question"
        if (line.length() > 2 && Character.isDigit(line.charAt(0)) && line.charAt(1) == '.') {
            return line.substring(2).trim();
        }
        // Handle numbered lists with parentheses "1) Question"
        if (line.length() > 2 && Character.isDigit(line.charAt(0)) && line.charAt(1) == ')') {
            return line.substring(2).trim();
        }
        return line.trim();
    }

    private void setSectionContent(EmailHelpResponse response, String section, String content) {
        if (section.equals("summary")) {
            response.setSummary(content.trim());
        } else if (section.equals("action")) {
            response.setActionPlan(content.trim());
        }
    }
}