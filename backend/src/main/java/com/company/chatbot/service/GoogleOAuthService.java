package com.company.chatbot.service;

import com.google.api.client.auth.oauth2.TokenResponse;
import com.google.api.client.googleapis.auth.oauth2.GoogleAuthorizationCodeFlow;
import com.google.api.client.googleapis.auth.oauth2.GoogleClientSecrets;
import com.google.api.client.http.javanet.NetHttpTransport;
import com.google.api.client.json.gson.GsonFactory;
import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.util.Arrays;
import java.util.Collection;

@Service
public class GoogleOAuthService {

    @Value("${google.oauth.client-id:}")
    private String clientId;

    @Value("${google.oauth.client-secret:}")
    private String clientSecret;

    @Value("${google.oauth.redirect-uri:http://localhost:8081/api/google/oauth2callback}")
    private String redirectUri;

    private final TokenVaultService tokenVaultService;
    private GoogleAuthorizationCodeFlow flow;

    private static final Collection<String> SCOPES = Arrays.asList(
            "https://www.googleapis.com/auth/calendar.events",
            "https://www.googleapis.com/auth/gmail.readonly",
            "https://www.googleapis.com/auth/gmail.send",
            "https://www.googleapis.com/auth/gmail.modify",
            "profile",
            "email"
    );

    public GoogleOAuthService(TokenVaultService tokenVaultService) {
        this.tokenVaultService = tokenVaultService;
    }

    @PostConstruct
    public void initializeFlow() throws IOException {
        GoogleClientSecrets.Details details = new GoogleClientSecrets.Details();
        details.setClientId(clientId);
        details.setClientSecret(clientSecret);

        GoogleClientSecrets clientSecrets = new GoogleClientSecrets().setInstalled(details);

        this.flow = new GoogleAuthorizationCodeFlow.Builder(
                new NetHttpTransport(),
                GsonFactory.getDefaultInstance(),
                clientSecrets,
                SCOPES
        )
                .setAccessType("offline")
                .setApprovalPrompt("force")
                .build();
    }

    public String getAuthorizationUrl(Long userId) {
        if (flow == null) {
            throw new IllegalStateException("Google OAuth flow not initialized. Check configuration.");
        }
        return flow.newAuthorizationUrl()
                .setRedirectUri(redirectUri)
                .setState(String.valueOf(userId))
                .build();
    }

    @Transactional
    public void exchangeCodeForToken(String code, Long userId) throws IOException {
        exchangeCodeForToken(code, userId, "google");
    }

    @Transactional
    public void exchangeCodeForToken(String code, Long userId, String providerKey) throws IOException {
        TokenResponse response = flow.newTokenRequest(code)
                .setRedirectUri(redirectUri)
                .execute();

        String refreshToken = response.getRefreshToken();
        String accessToken = response.getAccessToken();
        Long expiresIn = response.getExpiresInSeconds();

        if (refreshToken == null && accessToken == null) {
            throw new IOException("Failed to obtain OAuth tokens from Google.");
        }

        String scopeStr = response.getScope() != null && !response.getScope().isBlank()
                ? response.getScope()
                : String.join(" ", SCOPES);

        if ("google".equals(providerKey) || providerKey == null || providerKey.isBlank()) {
            tokenVaultService.storeTokens(userId, "gmail", accessToken, refreshToken, expiresIn, scopeStr, null);
            tokenVaultService.storeTokens(userId, "calendar", accessToken, refreshToken, expiresIn, scopeStr, null);
        } else {
            tokenVaultService.storeTokens(userId, providerKey, accessToken, refreshToken, expiresIn, scopeStr, null);
        }
    }
}