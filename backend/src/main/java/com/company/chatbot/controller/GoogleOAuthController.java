package com.company.chatbot.controller;

import com.company.chatbot.repository.IntegrationConnectionRepository;
import com.company.chatbot.service.GoogleDataService;
import com.company.chatbot.service.GoogleOAuthService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.io.IOException;

@RestController
@RequestMapping("/api/google")
public class GoogleOAuthController {

    private final GoogleOAuthService oauthService;
    private final GoogleDataService dataService;
    private final IntegrationConnectionRepository connectionRepository;

    @Value("${app.agent.frontend-redirect-url:http://localhost:3000}")
    private String frontendUrl;

    @Autowired
    public GoogleOAuthController(
            GoogleOAuthService oauthService,
            GoogleDataService dataService,
            IntegrationConnectionRepository connectionRepository
    ) {
        this.oauthService = oauthService;
        this.dataService = dataService;
        this.connectionRepository = connectionRepository;
    }

    @GetMapping("/auth-url")
    public ResponseEntity<String> getAuthorizationUrl(@RequestParam Long userId) throws IOException {
        String url = oauthService.getAuthorizationUrl(userId);
        return ResponseEntity.ok(url);
    }

    @GetMapping("/oauth2callback")
    public ResponseEntity<Void> handleOAuthCallback(@RequestParam String code, @RequestParam("state") String state) {
        String dashboardUrl = frontendUrl + "/";
        try {
            String[] parts = state.split(":");
            Long userId = Long.parseLong(parts[0]);
            String providerKey = parts.length >= 2 ? parts[1] : "google";
            oauthService.exchangeCodeForToken(code, userId, providerKey);

            HttpHeaders headers = new HttpHeaders();
            headers.add("Location", dashboardUrl + "?google_auth=success&provider=" + providerKey);
            return new ResponseEntity<>(headers, HttpStatus.FOUND);

        } catch (IOException | NumberFormatException e) {
            HttpHeaders headers = new HttpHeaders();
            headers.add("Location", dashboardUrl + "?google_auth=error&message=" + e.getMessage());
            return new ResponseEntity<>(headers, HttpStatus.FOUND);
        }
    }

    @GetMapping("/critical-digest")
    public ResponseEntity<GoogleDataService.CriticalDigest> getCriticalDigest(
            @RequestParam Long userId,
            @RequestParam(required = false) String tz,
            @RequestParam(required = false) String lang) {
        try {
            GoogleDataService.CriticalDigest digest = dataService.getCriticalDigest(userId, tz, lang);
            return ResponseEntity.ok(digest);
        } catch (IOException e) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
    }
}