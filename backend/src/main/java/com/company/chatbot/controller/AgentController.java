package com.company.chatbot.controller;

import com.company.chatbot.entity.User;
import com.company.chatbot.repository.UserRepository;
import com.company.chatbot.service.GamificationService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.codec.ServerSentEvent;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Flux;

import java.util.Map;

@RestController
@RequestMapping("/api/agent")
@RequiredArgsConstructor
@Slf4j
public class AgentController {

    private final WebClient ragWebClient;
    private final UserRepository userRepository;
    private final GamificationService gamificationService;

    @PostMapping(value = "/message", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public Flux<ServerSentEvent<String>> sendMessage(@RequestBody Map<String, Object> body) {
        Long userId = body.get("userId") instanceof Number n ? n.longValue() : null;
        if (userId != null) {
            userRepository.findById(userId).ifPresent(user -> {
                gamificationService.awardPointsForMessage(user);
                user.setMessagesSent((user.getMessagesSent() != null ? user.getMessagesSent() : 0) + 1);
                userRepository.save(user);
                gamificationService.checkAndAwardAchievements(user);
            });
        }

        return ragWebClient.post()
                .uri("/agent/run")
                .contentType(MediaType.APPLICATION_JSON)
                .accept(MediaType.TEXT_EVENT_STREAM)
                .bodyValue(body)
                .retrieve()
                .bodyToFlux(new ParameterizedTypeReference<ServerSentEvent<String>>() {})
                .onErrorResume(err -> {
                    log.error("Agent SSE stream error: {}", err.getMessage());
                    return Flux.just(ServerSentEvent.<String>builder()
                            .event("error")
                            .data("{\"message\":\"Agent orchestrator unavailable: " + err.getMessage().replace("\"", "'") + "\"}")
                            .build());
                });
    }

    @PostMapping(value = "/steps/{stepId}/approve", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public Flux<ServerSentEvent<String>> approveStep(
            @PathVariable String stepId,
            @RequestBody(required = false) Map<String, Object> editedArgs) {
        return ragWebClient.post()
                .uri("/agent/resume")
                .contentType(MediaType.APPLICATION_JSON)
                .accept(MediaType.TEXT_EVENT_STREAM)
                .bodyValue(Map.of(
                        "step_id", stepId,
                        "decision", "APPROVE",
                        "edited_args", editedArgs != null ? editedArgs : Map.of()
                ))
                .retrieve()
                .bodyToFlux(new ParameterizedTypeReference<ServerSentEvent<String>>() {});
    }

    @PostMapping(value = "/steps/{stepId}/reject", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public Flux<ServerSentEvent<String>> rejectStep(@PathVariable String stepId) {
        return ragWebClient.post()
                .uri("/agent/resume")
                .contentType(MediaType.APPLICATION_JSON)
                .accept(MediaType.TEXT_EVENT_STREAM)
                .bodyValue(Map.of("step_id", stepId, "decision", "REJECT"))
                .retrieve()
                .bodyToFlux(new ParameterizedTypeReference<ServerSentEvent<String>>() {});
    }

    @PostMapping("/steps/{stepId}/undo")
    public ResponseEntity<?> undoStep(@PathVariable String stepId) {
        Map<String, Object> resp = ragWebClient.post()
                .uri("/agent/undo/{stepId}", stepId)
                .retrieve()
                .bodyToMono(new ParameterizedTypeReference<Map<String, Object>>() {})
                .block();
        if (resp != null && Boolean.FALSE.equals(resp.get("ok")) && Boolean.TRUE.equals(resp.get("expired"))) {
            return ResponseEntity.badRequest().body(resp);
        }
        return ResponseEntity.ok(resp != null ? resp : Map.of("ok", false));
    }

    @GetMapping("/sessions")
    public ResponseEntity<?> listSessions(@RequestParam Long userId) {
        Object resp = ragWebClient.get()
                .uri(uriBuilder -> uriBuilder.path("/agent/sessions").queryParam("user_id", userId).build())
                .retrieve()
                .bodyToMono(Object.class)
                .block();
        return ResponseEntity.ok(resp != null ? resp : java.util.List.of());
    }

    @GetMapping("/sessions/{id}")
    public ResponseEntity<?> getSession(@PathVariable String id) {
        Object resp = ragWebClient.get()
                .uri("/agent/sessions/{id}", id)
                .retrieve()
                .bodyToMono(Object.class)
                .block();
        return ResponseEntity.ok(resp != null ? resp : Map.of());
    }

    @DeleteMapping("/sessions/{id}")
    public ResponseEntity<?> deleteSession(@PathVariable String id) {
        Object resp = ragWebClient.delete()
                .uri("/agent/sessions/{id}", id)
                .retrieve()
                .bodyToMono(Object.class)
                .block();
        return ResponseEntity.ok(resp != null ? resp : Map.of("deleted", id));
    }

    @PostMapping("/runs/{runId}/cancel")
    public ResponseEntity<?> cancelRun(@PathVariable String runId) {
        Object resp = ragWebClient.post()
                .uri("/agent/runs/{runId}/cancel", runId)
                .retrieve()
                .bodyToMono(Object.class)
                .block();
        return ResponseEntity.ok(resp != null ? resp : Map.of("cancelled", runId));
    }

    @GetMapping("/steps/pending")
    public ResponseEntity<?> listPendingSteps(@RequestParam Long userId) {
        Object resp = ragWebClient.get()
                .uri(uriBuilder -> uriBuilder.path("/agent/steps/pending").queryParam("user_id", userId).build())
                .retrieve()
                .bodyToMono(Object.class)
                .block();
        return ResponseEntity.ok(resp != null ? resp : java.util.List.of());
    }
}
