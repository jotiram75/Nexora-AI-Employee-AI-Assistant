package com.company.chatbot.config;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.reactive.function.client.WebClient;

@Configuration
@Slf4j
public class RagWebClientConfig {

    @Value("${rag.api.base-url}")
    private String ragBaseUrl;

    @Bean
    public WebClient ragWebClient() {
        log.info("✅ Configuring RAG WebClient with base URL: {}", ragBaseUrl);

        return WebClient.builder()
                .baseUrl(ragBaseUrl)
                .defaultHeader("Content-Type", "application/json")
                .build();
    }
}