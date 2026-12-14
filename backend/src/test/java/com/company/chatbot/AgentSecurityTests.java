package com.company.chatbot;

import com.company.chatbot.config.SecurityConfig;
import com.company.chatbot.controller.AgentController;
import com.company.chatbot.repository.UserRepository;
import com.company.chatbot.security.JwtAuthenticationFilter;
import com.company.chatbot.security.JwtService;
import com.company.chatbot.security.RateLimitFilter;
import com.company.chatbot.service.GamificationService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.reactive.function.client.WebClient;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = AgentController.class)
@Import({SecurityConfig.class, JwtAuthenticationFilter.class, JwtService.class, RateLimitFilter.class})
class AgentSecurityTests {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private WebClient ragWebClient;

    @MockBean
    private UserRepository userRepository;

    @MockBean
    private GamificationService gamificationService;

    @Test
    void unauthenticatedAgentMessageReturns401() throws Exception {
        mockMvc.perform(post("/api/agent/message")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":1,\"message\":\"hello\"}"))
                .andExpect(status().isUnauthorized());
    }
}
