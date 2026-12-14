package com.company.chatbot.controller;

import com.company.chatbot.entity.AuditLog;
import com.company.chatbot.repository.AuditLogRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.OffsetDateTime;
import java.util.List;

@RestController
@RequestMapping("/api/audit")
@RequiredArgsConstructor
public class AuditController {

    private final AuditLogRepository auditLogRepository;

    @GetMapping
    public ResponseEntity<List<AuditLog>> getAuditLogs(
            @RequestParam Long userId,
            @RequestParam(required = false) String provider,
            @RequestParam(required = false) String risk,
            @RequestParam(required = false) String from,
            @RequestParam(required = false) String to,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        List<AuditLog> base = (provider != null && !provider.isBlank())
                ? auditLogRepository.findByUserIdAndProviderKeyOrderByCreatedAtDesc(userId, provider)
                : auditLogRepository.findTop100ByUserIdOrderByCreatedAtDesc(userId);

        OffsetDateTime fromDt = (from != null && !from.isBlank()) ? OffsetDateTime.parse(from) : null;
        OffsetDateTime toDt = (to != null && !to.isBlank()) ? OffsetDateTime.parse(to) : null;

        List<AuditLog> filtered = base.stream()
                .filter(a -> risk == null || risk.isBlank() || risk.equalsIgnoreCase(a.getRiskLevel()))
                .filter(a -> fromDt == null || !a.getCreatedAt().isBefore(fromDt))
                .filter(a -> toDt == null || !a.getCreatedAt().isAfter(toDt))
                .toList();

        int start = Math.min(page * size, filtered.size());
        int end = Math.min(start + size, filtered.size());
        return ResponseEntity.ok(filtered.subList(start, end));
    }
}
