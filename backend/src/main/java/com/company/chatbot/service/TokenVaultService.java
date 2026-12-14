package com.company.chatbot.service;

import com.company.chatbot.entity.IntegrationConnection;
import com.company.chatbot.entity.User;
import com.company.chatbot.repository.IntegrationConnectionRepository;
import com.company.chatbot.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.reactive.function.BodyInserters;
import org.springframework.web.reactive.function.client.WebClient;

import java.time.OffsetDateTime;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
@Slf4j
public class TokenVaultService {

    private static final Set<String> GOOGLE_PROVIDERS = Set.of(
            "gmail", "calendar", "drive", "docs", "sheets", "tasks", "contacts"
    );

    private final IntegrationConnectionRepository connectionRepository;
    private final UserRepository userRepository;
    private final TokenEncryptionService encryptionService;

    @Value("${google.oauth.client-id:}")
    private String googleClientId;

    @Value("${google.oauth.client-secret:}")
    private String googleClientSecret;

    @Value("${integrations.slack.client-id:}")
    private String slackClientId;
    @Value("${integrations.slack.client-secret:}")
    private String slackClientSecret;

    @Value("${integrations.jira.client-id:}")
    private String jiraClientId;
    @Value("${integrations.jira.client-secret:}")
    private String jiraClientSecret;

    @Value("${integrations.github.client-id:}")
    private String githubClientId;
    @Value("${integrations.github.client-secret:}")
    private String githubClientSecret;

    @Value("${integrations.notion.client-id:}")
    private String notionClientId;
    @Value("${integrations.notion.client-secret:}")
    private String notionClientSecret;

    private final WebClient httpClient = WebClient.builder().build();

    @Transactional
    public IntegrationConnection storeTokens(Long userId,
                                             String providerKey,
                                             String accessToken,
                                             String refreshToken,
                                             Long expiresInSeconds,
                                             String scopes,
                                             String externalAccount) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found: " + userId));

        IntegrationConnection conn = connectionRepository.findByUserIdAndProviderKey(userId, providerKey)
                .orElseGet(() -> {
                    IntegrationConnection c = new IntegrationConnection();
                    c.setUser(user);
                    c.setProviderKey(providerKey);
                    return c;
                });

        if (accessToken != null && !accessToken.isBlank()) {
            conn.setAccessTokenEnc(encryptionService.encrypt(accessToken));
        }
        if (refreshToken != null && !refreshToken.isBlank()) {
            conn.setRefreshTokenEnc(encryptionService.encrypt(refreshToken));
        }
        if (expiresInSeconds != null && expiresInSeconds > 0) {
            conn.setExpiresAt(OffsetDateTime.now().plusSeconds(expiresInSeconds));
        }
        if (scopes != null) {
            conn.setScopes(scopes);
        }
        if (externalAccount != null) {
            conn.setExternalAccount(externalAccount);
        }
        conn.setStatus("CONNECTED");
        return connectionRepository.save(conn);
    }

    @Transactional
    public String getValidAccessToken(Long userId, String providerKey) {
        IntegrationConnection conn = connectionRepository.findByUserIdAndProviderKey(userId, providerKey)
                .orElseThrow(() -> new IllegalStateException("Provider not connected: " + providerKey));

        if ("REVOKED".equals(conn.getStatus())) {
            throw new IllegalStateException("Provider connection revoked: " + providerKey);
        }

        String currentAccess = encryptionService.decrypt(conn.getAccessTokenEnc());
        boolean needsRefresh = currentAccess == null
                || currentAccess.isBlank()
                || (conn.getExpiresAt() != null && conn.getExpiresAt().isBefore(OffsetDateTime.now().plusSeconds(60)));

        if (!needsRefresh) {
            conn.setLastUsedAt(OffsetDateTime.now());
            connectionRepository.save(conn);
            return currentAccess;
        }

        String refreshToken = encryptionService.decrypt(conn.getRefreshTokenEnc());
        if (refreshToken == null || refreshToken.isBlank()) {
            conn.setStatus("EXPIRED");
            connectionRepository.save(conn);
            throw new IllegalStateException("Token expired and no refresh token available for: " + providerKey);
        }

        try {
            TokenRefreshResult refreshed = refreshProviderToken(providerKey, refreshToken);
            conn.setAccessTokenEnc(encryptionService.encrypt(refreshed.accessToken()));
            if (refreshed.refreshToken() != null && !refreshed.refreshToken().isBlank()) {
                conn.setRefreshTokenEnc(encryptionService.encrypt(refreshed.refreshToken()));
            }
            if (refreshed.expiresIn() != null) {
                conn.setExpiresAt(OffsetDateTime.now().plusSeconds(refreshed.expiresIn()));
            }
            conn.setStatus("CONNECTED");
            connectionRepository.save(conn);
            return refreshed.accessToken();
        } catch (Exception e) {
            log.warn("Token refresh failed for user={} provider={}: {}", userId, providerKey, e.getMessage());
            conn.setStatus("EXPIRED");
            connectionRepository.save(conn);
            throw new IllegalStateException("Token refresh failed for " + providerKey + "; please reconnect.", e);
        }
    }

    public String getDecryptedRefreshToken(Long userId, String providerKey) {
        IntegrationConnection conn = connectionRepository.findByUserIdAndProviderKey(userId, providerKey)
                .orElseThrow(() -> new IllegalStateException("Provider not connected: " + providerKey));
        return encryptionService.decrypt(conn.getRefreshTokenEnc());
    }

    private TokenRefreshResult refreshProviderToken(String providerKey, String refreshToken) {
        String tokenUrl;
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("grant_type", "refresh_token");
        form.add("refresh_token", refreshToken);

        if (GOOGLE_PROVIDERS.contains(providerKey)) {
            tokenUrl = "https://oauth2.googleapis.com/token";
            form.add("client_id", googleClientId);
            form.add("client_secret", googleClientSecret);
        } else if ("slack".equals(providerKey)) {
            tokenUrl = "https://slack.com/api/oauth.v2.access";
            form.add("client_id", slackClientId);
            form.add("client_secret", slackClientSecret);
        } else if ("jira".equals(providerKey)) {
            tokenUrl = "https://auth.atlassian.com/oauth/token";
            form.add("client_id", jiraClientId);
            form.add("client_secret", jiraClientSecret);
        } else if ("github".equals(providerKey)) {
            tokenUrl = "https://github.com/login/oauth/access_token";
            form.add("client_id", githubClientId);
            form.add("client_secret", githubClientSecret);
        } else if ("notion".equals(providerKey)) {
            tokenUrl = "https://api.notion.com/v1/oauth/token";
            form.add("client_id", notionClientId);
            form.add("client_secret", notionClientSecret);
        } else {
            throw new IllegalStateException("Refresh not supported for provider: " + providerKey);
        }

        Map<String, Object> body = httpClient.post()
                .uri(tokenUrl)
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .accept(MediaType.APPLICATION_JSON)
                .body(BodyInserters.fromFormData(form))
                .retrieve()
                .bodyToMono(new ParameterizedTypeReference<Map<String, Object>>() {})
                .block();

        if (body == null || !body.containsKey("access_token")) {
            throw new IllegalStateException("No access_token in refresh response for " + providerKey);
        }
        String newAccess = String.valueOf(body.get("access_token"));
        String newRefresh = body.get("refresh_token") != null ? String.valueOf(body.get("refresh_token")) : null;
        Long expiresIn = body.get("expires_in") instanceof Number n ? n.longValue() : 3600L;
        return new TokenRefreshResult(newAccess, newRefresh, expiresIn);
    }

    private record TokenRefreshResult(String accessToken, String refreshToken, Long expiresIn) {}
}
