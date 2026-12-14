package com.company.chatbot.controller;

import com.company.chatbot.entity.User;
import com.company.chatbot.entity.Workflow;
import com.company.chatbot.repository.UserRepository;
import com.company.chatbot.repository.WorkflowRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.reactive.function.client.WebClient;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/workflows")
@RequiredArgsConstructor
public class WorkflowController {

    private final WorkflowRepository workflowRepository;
    private final UserRepository userRepository;
    private final WebClient ragWebClient;

    @GetMapping
    public ResponseEntity<List<Workflow>> list(@RequestParam Long userId) {
        return ResponseEntity.ok(workflowRepository.findByUserIdOrderByIdDesc(userId));
    }

    @PostMapping
    public ResponseEntity<?> create(@RequestBody Map<String, Object> body) {
        Long userId = ((Number) body.get("userId")).longValue();
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));

        Workflow wf = new Workflow();
        wf.setUser(user);
        wf.setName(String.valueOf(body.getOrDefault("name", "Untitled Workflow")));
        wf.setTrigger(String.valueOf(body.getOrDefault("trigger", "manual")));
        wf.setPromptOrSteps(String.valueOf(body.getOrDefault("promptOrSteps", "{}")));
        wf.setEnabled(body.get("enabled") instanceof Boolean b ? b : true);
        return ResponseEntity.ok(workflowRepository.save(wf));
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        Workflow wf = workflowRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Workflow not found"));
        if (body.containsKey("name")) wf.setName(String.valueOf(body.get("name")));
        if (body.containsKey("trigger")) wf.setTrigger(String.valueOf(body.get("trigger")));
        if (body.containsKey("promptOrSteps")) wf.setPromptOrSteps(String.valueOf(body.get("promptOrSteps")));
        if (body.get("enabled") instanceof Boolean b) wf.setEnabled(b);
        return ResponseEntity.ok(workflowRepository.save(wf));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        workflowRepository.deleteById(id);
        return ResponseEntity.ok(Map.of("deleted", id));
    }

    @PostMapping("/{id}/run")
    public ResponseEntity<?> runNow(@PathVariable Long id) {
        Workflow wf = workflowRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Workflow not found"));
        wf.setLastRun(OffsetDateTime.now());
        workflowRepository.save(wf);

        try {
            Map<String, Object> result = ragWebClient.post()
                    .uri("/workflows/enqueue")
                    .bodyValue(Map.of(
                            "workflow_id", wf.getId(),
                            "user_id", wf.getUserId(),
                            "name", wf.getName(),
                            "prompt_or_steps", wf.getPromptOrSteps()
                    ))
                    .retrieve()
                    .bodyToMono(new ParameterizedTypeReference<Map<String, Object>>() {})
                    .block();
            return ResponseEntity.ok(Map.of("status", "enqueued", "workflow", wf, "worker", result != null ? result : Map.of()));
        } catch (Exception e) {
            return ResponseEntity.ok(Map.of("status", "queued_local", "workflow", wf, "error", e.getMessage()));
        }
    }
}
