package com.company.chatbot.controller;

import com.company.chatbot.entity.AuditLog;
import com.company.chatbot.entity.Department;
import com.company.chatbot.entity.DepartmentIntegration;
import com.company.chatbot.entity.IntegrationProvider;
import com.company.chatbot.entity.McpServer;
import com.company.chatbot.repository.AuditLogRepository;
import com.company.chatbot.repository.DepartmentIntegrationRepository;
import com.company.chatbot.repository.DepartmentRepository;
import com.company.chatbot.repository.IntegrationProviderRepository;
import com.company.chatbot.repository.McpServerRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin")
@RequiredArgsConstructor
public class AdminController {

    private final IntegrationProviderRepository providerRepository;
    private final DepartmentIntegrationRepository departmentIntegrationRepository;
    private final DepartmentRepository departmentRepository;
    private final McpServerRepository mcpServerRepository;
    private final AuditLogRepository auditLogRepository;

    @GetMapping("/integrations")
    public ResponseEntity<List<IntegrationProvider>> listAllProviders() {
        return ResponseEntity.ok(providerRepository.findAll());
    }

    @PostMapping("/integrations/department")
    public ResponseEntity<DepartmentIntegration> toggleDepartmentIntegration(@RequestBody Map<String, Object> body) {
        String department = String.valueOf(body.get("department"));
        String providerKey = String.valueOf(body.get("providerKey"));
        boolean enabled = body.get("enabled") instanceof Boolean b ? b : true;

        DepartmentIntegration di = departmentIntegrationRepository
                .findByDepartmentAndProviderKey(department, providerKey)
                .orElseGet(() -> {
                    DepartmentIntegration created = new DepartmentIntegration();
                    created.setDepartment(department);
                    created.setProviderKey(providerKey);
                    return created;
                });
        di.setEnabled(enabled);
        di.setUpdatedAt(OffsetDateTime.now());
        return ResponseEntity.ok(departmentIntegrationRepository.save(di));
    }

    @GetMapping("/mcp")
    public ResponseEntity<List<McpServer>> listOrgMcpServers() {
        return ResponseEntity.ok(mcpServerRepository.findByUserIdIsNull());
    }

    @PostMapping("/mcp")
    public ResponseEntity<McpServer> addOrgMcpServer(@RequestBody Map<String, String> body) {
        McpServer server = new McpServer();
        server.setUserId(null); // org-wide
        server.setName(body.get("name"));
        server.setUrl(body.get("url"));
        server.setEnabled(true);
        return ResponseEntity.ok(mcpServerRepository.save(server));
    }

    @GetMapping("/audit")
    public ResponseEntity<List<AuditLog>> listOrgAuditLogs() {
        return ResponseEntity.ok(auditLogRepository.findTop200ByOrderByCreatedAtDesc());
    }

    @GetMapping("/departments")
    public ResponseEntity<List<Department>> listAllDepartments() {
        return ResponseEntity.ok(departmentRepository.findAll());
    }

    @PostMapping("/departments")
    public ResponseEntity<Department> createDepartment(@RequestBody Map<String, Object> body) {
        String name = String.valueOf(body.get("name")).trim();
        Department dept = departmentRepository.findByNameIgnoreCase(name).orElseGet(Department::new);
        dept.setName(name);
        dept.setActive(body.get("active") instanceof Boolean b ? b : true);
        return ResponseEntity.ok(departmentRepository.save(dept));
    }

    @PutMapping("/departments/{id}")
    public ResponseEntity<Department> updateDepartment(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        Department dept = departmentRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Department not found"));
        if (body.containsKey("name")) dept.setName(String.valueOf(body.get("name")).trim());
        if (body.get("active") instanceof Boolean b) dept.setActive(b);
        return ResponseEntity.ok(departmentRepository.save(dept));
    }
}
