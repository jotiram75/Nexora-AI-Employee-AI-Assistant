package com.company.chatbot.controller;

import com.company.chatbot.entity.*;
import com.company.chatbot.repository.*;
import com.company.chatbot.service.TokenVaultService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.reactive.function.BodyInserters;
import org.springframework.web.reactive.function.client.WebClient;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.*;

@RestController
@RequestMapping("/api/integrations")
@RequiredArgsConstructor
@Slf4j
public class IntegrationController {

    private static final Set<String> GOOGLE_PROVIDERS = Set.of(
            "gmail", "calendar", "drive", "docs", "sheets", "tasks", "contacts"
    );

    private final IntegrationProviderRepository providerRepository;
    private final IntegrationConnectionRepository connectionRepository;
    private final DepartmentIntegrationRepository departmentIntegrationRepository;
    private final McpServerRepository mcpServerRepository;
    private final UserRepository userRepository;
    private final TokenVaultService tokenVaultService;
    private final WebClient ragWebClient;

    @Value("${app.integrations.redirect-base-url:http://localhost:3000/api/integrations}")
    private String redirectBaseUrl;

    @Value("${app.agent.frontend-redirect-url:http://localhost:3000}")
    private String frontendUrl;

    @Value("${google.oauth.client-id:}")
    private String googleClientId;
    @Value("${google.oauth.client-secret:}")
    private String googleClientSecret;
    @Value("${google.oauth.redirect-uri:http://localhost:8081/api/google/oauth2callback}")
    private String googleRedirectUri;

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

    @Value("${integrations.trello.client-id:}")
    private String trelloClientId;
    @Value("${integrations.teams.client-id:}")
    private String teamsClientId;
    @Value("${integrations.zoom.client-id:}")
    private String zoomClientId;

    private final WebClient oauthClient = WebClient.builder().build();

    @GetMapping
    public ResponseEntity<List<Map<String, Object>>> listIntegrations(@RequestParam Long userId) {
        User user = userRepository.findById(userId).orElse(null);
        String dept = user != null && user.getDepartment() != null ? user.getDepartment() : "General";

        List<IntegrationProvider> providers = providerRepository.findByEnabledTrueOrderByIdAsc();
        Map<String, IntegrationConnection> userConns = new HashMap<>();
        for (IntegrationConnection c : connectionRepository.findByUserId(userId)) {
            userConns.put(c.getProviderKey(), c);
        }
        Map<String, Boolean> deptOverrides = new HashMap<>();
        for (DepartmentIntegration di : departmentIntegrationRepository.findByDepartment(dept)) {
            deptOverrides.put(di.getProviderKey(), di.getEnabled());
        }

        List<Map<String, Object>> result = new ArrayList<>();
        for (IntegrationProvider p : providers) {
            if ("internal".equals(p.getKey())) continue;
            boolean blockedByAdmin = !deptOverrides.getOrDefault(p.getKey(), true);
            IntegrationConnection conn = userConns.get(p.getKey());
            String connScopes = conn != null && conn.getScopes() != null ? conn.getScopes() : "";
            List<String> missingScopes = new ArrayList<>();
            if (conn != null && p.getScopesDefault() != null && !p.getScopesDefault().isBlank()) {
                Set<String> granted = new HashSet<>(Arrays.asList(connScopes.split("\\s+")));
                for (String reqScope : p.getScopesDefault().split("\\s+")) {
                    if (!reqScope.isBlank() && !granted.contains(reqScope)) {
                        missingScopes.add(reqScope);
                    }
                }
            }
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("key", p.getKey());
            row.put("displayName", p.getDisplayName());
            row.put("authType", p.getAuthType());
            row.put("scopesDefault", p.getScopesDefault());
            row.put("configured", isProviderConfigured(p.getKey()));
            row.put("status", blockedByAdmin ? "BLOCKED_BY_ADMIN" : (conn != null ? conn.getStatus() : "DISCONNECTED"));
            row.put("scopes", connScopes);
            row.put("missingScopes", missingScopes);
            row.put("lastUsedAt", conn != null ? conn.getLastUsedAt() : null);
            row.put("blockedByAdmin", blockedByAdmin);
            row.put("externalAccount", conn != null ? conn.getExternalAccount() : null);
            result.add(row);
        }
        return ResponseEntity.ok(result);
    }

    @GetMapping("/{provider}/auth-url")
    public ResponseEntity<?> getAuthUrl(@PathVariable String provider,
                                        @RequestParam Long userId,
                                        @RequestParam(required = false) String scopes) {
        IntegrationProvider p = providerRepository.findByKey(provider).orElse(null);
        if (p == null) {
            return ResponseEntity.badRequest().body(Map.of("error", "Unknown provider: " + provider));
        }

        String requestedScopes = (scopes != null && !scopes.isBlank()) ? scopes : p.getScopesDefault();
        String callbackUrl = redirectBaseUrl + "/" + provider + "/callback";
        String state = userId + ":" + provider + ":" + UUID.randomUUID();

        String authUrl;
        if (GOOGLE_PROVIDERS.contains(provider)) {
            if (googleClientId == null || googleClientId.isBlank()) {
                return ResponseEntity.badRequest().body(Map.of("error", "GOOGLE_OAUTH_CLIENT_ID is not set in .env"));
            }
            authUrl = "https://accounts.google.com/o/oauth2/v2/auth?client_id=" + enc(googleClientId)
                    + "&redirect_uri=" + enc(googleRedirectUri)
                    + "&response_type=code&access_type=offline&prompt=consent"
                    + "&scope=" + enc(requestedScopes)
                    + "&state=" + enc(state);
        } else if ("slack".equals(provider)) {
            if (slackClientId == null || slackClientId.isBlank()) {
                return ResponseEntity.badRequest().body(Map.of("error", "SLACK_CLIENT_ID is not set in .env. Use 'Paste Token' instead."));
            }
            authUrl = "https://slack.com/oauth/v2/authorize?client_id=" + enc(slackClientId)
                    + "&scope=" + enc(requestedScopes)
                    + "&redirect_uri=" + enc(callbackUrl)
                    + "&state=" + enc(state);
        } else if ("jira".equals(provider)) {
            if (jiraClientId == null || jiraClientId.isBlank()) {
                return ResponseEntity.badRequest().body(Map.of("error", "JIRA_CLIENT_ID is not set in .env. Use 'Paste Token' instead."));
            }
            authUrl = "https://auth.atlassian.com/authorize?audience=api.atlassian.com&client_id=" + enc(jiraClientId)
                    + "&scope=" + enc(requestedScopes)
                    + "&redirect_uri=" + enc(callbackUrl)
                    + "&state=" + enc(state)
                    + "&response_type=code&prompt=consent";
        } else if ("github".equals(provider)) {
            if (githubClientId == null || githubClientId.isBlank()) {
                return ResponseEntity.badRequest().body(Map.of("error", "GITHUB_CLIENT_ID is not set in .env. Use 'Paste Token' instead."));
            }
            authUrl = "https://github.com/login/oauth/authorize?client_id=" + enc(githubClientId)
                    + "&scope=" + enc(requestedScopes)
                    + "&redirect_uri=" + enc(callbackUrl)
                    + "&state=" + enc(state);
        } else if ("notion".equals(provider)) {
            if (notionClientId == null || notionClientId.isBlank()) {
                return ResponseEntity.badRequest().body(Map.of("error", "NOTION_CLIENT_ID is not set in .env. Use 'Paste Token' instead."));
            }
            authUrl = "https://api.notion.com/v1/oauth/authorize?client_id=" + enc(notionClientId)
                    + "&response_type=code&owner=user"
                    + "&redirect_uri=" + enc(callbackUrl)
                    + "&state=" + enc(state);
        } else if ("trello".equals(provider)) {
            if (trelloClientId == null || trelloClientId.isBlank()) {
                return ResponseEntity.badRequest().body(Map.of("error", "TRELLO_CLIENT_ID is not set in .env. Use 'Paste Token' instead."));
            }
            authUrl = "https://trello.com/1/authorize?expiration=never&scope=" + enc(requestedScopes)
                    + "&response_type=token&key=" + enc(trelloClientId)
                    + "&return_url=" + enc(callbackUrl);
        } else if ("teams".equals(provider)) {
            if (teamsClientId == null || teamsClientId.isBlank()) {
                return ResponseEntity.badRequest().body(Map.of("error", "TEAMS_CLIENT_ID is not set in .env. Use 'Paste Token' instead."));
            }
            authUrl = "https://login.microsoftonline.com/common/oauth2/v2.0/authorize?client_id=" + enc(teamsClientId)
                    + "&response_type=code&redirect_uri=" + enc(callbackUrl)
                    + "&scope=" + enc(requestedScopes) + "&state=" + enc(state);
        } else if ("zoom".equals(provider)) {
            if (zoomClientId == null || zoomClientId.isBlank()) {
                return ResponseEntity.badRequest().body(Map.of("error", "ZOOM_CLIENT_ID is not set in .env. Use 'Paste Token' instead."));
            }
            authUrl = "https://zoom.us/oauth/authorize?response_type=code&client_id=" + enc(zoomClientId)
                    + "&redirect_uri=" + enc(callbackUrl) + "&state=" + enc(state);
        } else {
            return ResponseEntity.badRequest().body(Map.of("error", "OAuth not configured for: " + provider));
        }
        return ResponseEntity.ok(Map.of("url", authUrl, "provider", provider));
    }

    @GetMapping("/{provider}/callback")
    public ResponseEntity<Void> handleCallback(@PathVariable String provider,
                                               @RequestParam String code,
                                               @RequestParam String state) {
        try {
            Long userId = Long.parseLong(state.split(":")[0]);
            String callbackUrl = redirectBaseUrl + "/" + provider + "/callback";
            Map<String, Object> tokenData = exchangeCode(provider, code, callbackUrl);
            String accessToken = (String) tokenData.get("access_token");
            String refreshToken = (String) tokenData.get("refresh_token");
            Long expiresIn = tokenData.get("expires_in") instanceof Number n ? n.longValue() : 3600L;
            String scope = (String) tokenData.getOrDefault("scope", "");

            tokenVaultService.storeTokens(userId, provider, accessToken, refreshToken, expiresIn, scope, null);
            HttpHeaders headers = new HttpHeaders();
            headers.add("Location", frontendUrl + "/?integration_connected=" + provider);
            return new ResponseEntity<>(headers, HttpStatus.FOUND);
        } catch (Exception e) {
            log.error("OAuth callback error for provider={}: {}", provider, e.getMessage());
            HttpHeaders headers = new HttpHeaders();
            headers.add("Location", frontendUrl + "/?integration_error=" + enc(e.getMessage()));
            return new ResponseEntity<>(headers, HttpStatus.FOUND);
        }
    }

    @DeleteMapping("/{provider}")
    @Transactional
    public ResponseEntity<?> disconnect(@PathVariable String provider, @RequestParam Long userId) {
        connectionRepository.deleteByUserIdAndProviderKey(userId, provider);
        return ResponseEntity.ok(Map.of("disconnected", provider, "userId", userId));
    }

    @PostMapping("/mcp")
    public ResponseEntity<?> registerMcpServer(@RequestBody Map<String, Object> body) {
        Long userId = body.get("userId") instanceof Number n ? n.longValue() : null;
        String name = String.valueOf(body.getOrDefault("name", "")).trim();
        String url = String.valueOf(body.getOrDefault("url", "")).trim();
        Object authObj = body.get("auth");
        @SuppressWarnings("unchecked")
        Map<String, Object> authMap = authObj instanceof Map<?, ?> m ? (Map<String, Object>) m : Map.of();
        if (name.isEmpty() || url.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "name and url are required"));
        }

        McpServer server = new McpServer();
        server.setUserId(userId);
        server.setName(name);
        server.setUrl(url);
        if (!authMap.isEmpty()) {
            server.setAuth("{\"hasToken\":true}");
        }
        server.setEnabled(true);
        McpServer saved = mcpServerRepository.save(server);

        try {
            Map<String, Object> ragResp = ragWebClient.post()
                    .uri("/mcp/register")
                    .bodyValue(Map.of(
                            "server_id", saved.getId(),
                            "name", name,
                            "url", url,
                            "user_id", userId != null ? userId : 0,
                            "auth", authMap
                    ))
                    .retrieve()
                    .bodyToMono(new ParameterizedTypeReference<Map<String, Object>>() {})
                    .block();
            return ResponseEntity.ok(Map.of("server", saved, "discovery", ragResp != null ? ragResp : Map.of()));
        } catch (Exception e) {
            return ResponseEntity.ok(Map.of("server", saved, "warning", "Saved locally; MCP discovery failed: " + e.getMessage()));
        }
    }

    @PostMapping("/{provider}/token")
    public ResponseEntity<?> connectWithToken(@PathVariable String provider, @RequestBody Map<String, Object> body) {
        Long userId = body.get("userId") instanceof Number n ? n.longValue() : null;
        String token = String.valueOf(body.getOrDefault("token", "")).trim();
        String account = body.get("account") != null ? String.valueOf(body.get("account")).trim() : null;
        if (userId == null || token.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "userId and token are required"));
        }
        IntegrationProvider p = providerRepository.findByKey(provider).orElse(null);
        String scopes = p != null ? p.getScopesDefault() : "";
        tokenVaultService.storeTokens(userId, provider, token, null, 365L * 24 * 3600, scopes, account);
        return ResponseEntity.ok(Map.of("connected", provider, "userId", userId));
    }

    @DeleteMapping("/mcp/{id}")
    public ResponseEntity<?> deleteMcpServer(@PathVariable Long id) {
        mcpServerRepository.deleteById(id);
        return ResponseEntity.ok(Map.of("deleted", id));
    }

    private boolean isProviderConfigured(String key) {
        if (GOOGLE_PROVIDERS.contains(key)) return googleClientId != null && !googleClientId.isBlank();
        return switch (key) {
            case "slack" -> slackClientId != null && !slackClientId.isBlank();
            case "jira" -> jiraClientId != null && !jiraClientId.isBlank();
            case "github" -> githubClientId != null && !githubClientId.isBlank();
            case "notion" -> notionClientId != null && !notionClientId.isBlank();
            case "trello" -> trelloClientId != null && !trelloClientId.isBlank();
            case "teams" -> teamsClientId != null && !teamsClientId.isBlank();
            case "zoom" -> zoomClientId != null && !zoomClientId.isBlank();
            default -> false;
        };
    }

    @GetMapping("/mcp")
    public ResponseEntity<List<McpServer>> listMcpServers(@RequestParam Long userId) {
        return ResponseEntity.ok(mcpServerRepository.findByUserIdOrUserIdIsNull(userId));
    }

    private Map<String, Object> exchangeCode(String provider, String code, String callbackUrl) {
        String tokenUrl;
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("code", code);
        form.add("redirect_uri", callbackUrl);
        form.add("grant_type", "authorization_code");

        if (GOOGLE_PROVIDERS.contains(provider)) {
            tokenUrl = "https://oauth2.googleapis.com/token";
            form.add("client_id", googleClientId);
            form.add("client_secret", googleClientSecret);
        } else if ("slack".equals(provider)) {
            tokenUrl = "https://slack.com/api/oauth.v2.access";
            form.add("client_id", slackClientId);
            form.add("client_secret", slackClientSecret);
        } else if ("jira".equals(provider)) {
            tokenUrl = "https://auth.atlassian.com/oauth/token";
            form.add("client_id", jiraClientId);
            form.add("client_secret", jiraClientSecret);
        } else if ("github".equals(provider)) {
            tokenUrl = "https://github.com/login/oauth/access_token";
            form.add("client_id", githubClientId);
            form.add("client_secret", githubClientSecret);
        } else if ("notion".equals(provider)) {
            tokenUrl = "https://api.notion.com/v1/oauth/token";
            form.add("client_id", notionClientId);
            form.add("client_secret", notionClientSecret);
        } else {
            throw new IllegalArgumentException("Unsupported OAuth provider: " + provider);
        }

        Map<String, Object> resp = oauthClient.post()
                .uri(tokenUrl)
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .accept(MediaType.APPLICATION_JSON)
                .body(BodyInserters.fromFormData(form))
                .retrieve()
                .bodyToMono(new ParameterizedTypeReference<Map<String, Object>>() {})
                .block();
        if (resp == null || !resp.containsKey("access_token")) {
            throw new IllegalStateException("Token exchange failed for " + provider);
        }
        return resp;
    }

    private String enc(String v) {
        return URLEncoder.encode(v != null ? v : "", StandardCharsets.UTF_8);
    }
}
