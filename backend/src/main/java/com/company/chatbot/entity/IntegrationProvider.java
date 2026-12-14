package com.company.chatbot.entity;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "integration_providers")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class IntegrationProvider {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 64)
    private String key;

    @Column(name = "display_name", nullable = false, length = 128)
    private String displayName;

    @Column(name = "auth_type", nullable = false, length = 32)
    private String authType = "OAUTH2";

    @Column(name = "scopes_default", columnDefinition = "TEXT")
    private String scopesDefault = "";

    @Column(nullable = false)
    private Boolean enabled = true;
}
