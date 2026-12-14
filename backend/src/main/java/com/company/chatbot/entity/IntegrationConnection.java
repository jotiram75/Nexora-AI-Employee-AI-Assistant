package com.company.chatbot.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.OffsetDateTime;

@Entity
@Table(name = "integration_connections",
       uniqueConstraints = @UniqueConstraint(columnNames = {"user_id", "provider_key"}))
@Data
@NoArgsConstructor
@AllArgsConstructor
public class IntegrationConnection {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    @JsonIgnore
    private User user;

    @Column(name = "provider_key", nullable = false, length = 64)
    private String providerKey;

    @Column(name = "access_token_enc", columnDefinition = "TEXT")
    @JsonIgnore
    private String accessTokenEnc;

    @Column(name = "refresh_token_enc", columnDefinition = "TEXT")
    @JsonIgnore
    private String refreshTokenEnc;

    @Column(name = "expires_at")
    private OffsetDateTime expiresAt;

    @Column(columnDefinition = "TEXT")
    private String scopes = "";

    @Column(nullable = false, length = 32)
    private String status = "CONNECTED";

    @Column(name = "external_account")
    private String externalAccount;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now();

    @Column(name = "last_used_at")
    private OffsetDateTime lastUsedAt;
}
