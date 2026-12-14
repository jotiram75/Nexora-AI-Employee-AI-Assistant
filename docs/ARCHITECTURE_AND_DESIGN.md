# Nexora AI – Employee AI Assistant (`S5project`) — Complete HLD, LLD, Features & Technology Stack

This document provides the complete **High-Level Design (HLD)**, **Low-Level Design (LLD)**, **Implemented Features**, and **Tools & Technologies** inventory for **Nexora AI – Employee AI Assistant** (evolved from `employee-chatbot`).

---

## 1. High-Level Design (HLD)

### 1.1 System Overview
The platform is a full-stack, containerized, multi-service AI workplace assistant that lets employees operate Google Workspace, third-party SaaS tools, MCP servers, and internal knowledge/learning systems from a single conversational interface with **human-in-the-loop safety**, **AES-GCM encrypted per-user OAuth tokens**, **SSE streaming**, and **gamification**.

### 1.2 System Architecture Diagram

```mermaid
flowchart LR
    User["User Browser"] -->|"HTTP :3000 (SPA + Web Speech)"| Nginx["Nginx (frontend)"]
    Nginx -->|"/api/* (SSE + REST, 320s timeout)"| API["Spring Boot 3.3.5 API (:8081)"]

    subgraph Core["Spring Boot Core (Identity, Vault, Audit, Gamification)"]
        API --> Sec["Spring Security + JWT + RateLimitFilter"]
        Sec --> Vault["TokenVaultService (AES-GCM-256)"]
        Sec --> Controllers["15 REST/SSE Controllers"]
    end

    API -->|"JDBC / JPA + Flyway"| PG["PostgreSQL 16 + pgvector (:5432)"]
    API -->|"WebClient HTTP/SSE"| RAG["FastAPI Agent & RAG (:8000)"]
    API -->|"Sliding-Window Rate Limit"| Redis["Redis 7 (:6379)"]

    subgraph Agent["Python Agent Orchestrator (rag-backend)"]
        RAG --> Orch["AgentOrchestrator (SSE Loop, Undo)"]
        Orch --> Policy["PolicyEngine (READ/WRITE/SENSITIVE/BLOCKED)"]
        Orch --> Reg["ToolRegistry (catalog.json + DB)"]
        Orch --> LLM["LLMProvider (Ollama/OpenAI/Gemini/Anthropic)"]
        Orch --> Conn["Connectors (Google Suite, 3rd-Party, Internal, MCP)"]
        Conn -->|"X-Internal-Secret /internal/vault/token"| Vault
    end

    Conn -->|"OAuth2 Access Tokens"| Ext["Google, Slack, Jira, GitHub, Notion, Trello, Teams, Zoom, MCP"]
    RAG -->|"psycopg3 Pool (FTS + pgvector)"| PG
    LLM --> Ollama["Ollama (:11434) / Hosted LLM"]
    Worker["Python Background Worker"] -->|"BLPOP workflow_jobs"| Redis
    Worker --> Orch
```

### 1.3 Container & Deployment Topology (`compose.yaml`)
The Docker Compose stack (`employee-chatbot`) orchestrates **8 services**:
1. **`postgres`** (`pgvector/pgvector:pg16`): Relational, JSONB, full-text search, and 384-d `pgvector` store (`pg_isready` healthcheck).
2. **`redis`** (`redis:7-alpine`): Workflow job queue (`workflow_jobs`) and per-user sliding-window rate limiting (`redis-cli ping` healthcheck).
3. **`ollama`** (`ollama/ollama:latest`): Local LLM inference server with persistent `ollama_data` volume.
4. **`model-init`**: One-shot initializer that pulls `${OLLAMA_MODEL:-llama3.2:latest}` after `ollama` is healthy.
5. **`rag`** (`./rag-backend/Dockerfile`): FastAPI Agent Orchestrator + RAG service on port `8000`.
6. **`api`** (`./backend/Dockerfile`, multi-stage Maven + `eclipse-temurin:17-jre-jammy`, non-root `appuser`): Spring Boot Core API on port `8081`.
7. **`frontend`** (`./frontend/Dockerfile` + `nginx.conf`): Serves `frontend/` on `127.0.0.1:${APP_PORT:-3000}:80` and proxies `/api/` to `http://api:8081/api/` (with `proxy_buffering off` / 320s timeouts).
8. **`worker`** (`./rag-backend/Dockerfile`, `command: ["python", "worker.py"]`): Background worker consuming Redis `workflow_jobs` to execute scheduled/queued automations.

*(Legacy `docker-compose.yml` also remains as a minimal local helper with `postgres-db` and `sonarqube:lts`.)*

---

## 2. Tools & Technologies

| Layer | Technology / Tool | Version / Exact Details |
| :--- | :--- | :--- |
| **Backend Core** | Java, Spring Boot | Java 17, Spring Boot `3.3.5` (`web`, `data-jpa`, `security`, `data-redis`, `actuator`, `websocket`, `validation`, `webflux`) |
| **Auth & Crypto** | JJWT, BCrypt, Java JCE | `io.jsonwebtoken:jjwt-*` `0.12.6`, `BCryptPasswordEncoder`, `AES/GCM/NoPadding` (256-bit) |
| **Migrations & Metrics** | Flyway, Micrometer | `flyway-core`, `flyway-database-postgresql`, `micrometer-registry-prometheus` |
| **Backend Utilities** | Lombok, Maven, Sonar | Lombok `1.18.34`, `maven-compiler-plugin:3.11.0`, `sonar-maven-plugin:3.10.0.2594` |
| **Google SDKs** | Google API Client, OAuth, Calendar, Gmail | `google-api-client:1.33.0`, `google-oauth-client-jetty:1.33.0`, `calendar:v3-rev20220715-1.32.1`, `gmail:v1-rev20220404-1.32.1` |
| **Python Agent & RAG** | Python, FastAPI, Uvicorn, HTTPX | `fastapi==0.166.0`, `uvicorn[standard]==0.56.0`, `httpx==0.28.1`, `requests==2.34.2`, `psycopg[binary,pool]==3.2.10`, `redis==5.2.1` |
| **LLM Providers** | Ollama + Pluggable Cloud | Ollama (`/api/chat`, `/api/generate`), OpenAI, Google Gemini, Anthropic Claude |
| **Database & Cache** | PostgreSQL + pgvector, Redis, H2 | `pgvector/pgvector:pg16`, `redis:7-alpine`, HikariCP (`max=15`, `min-idle=5`), H2 (optional) |
| **Frontend (`frontend`)** | React, Vite, Tailwind CSS | `react 18.3.1`, `axios 1.13.2`, `lucide-react ^0.561.0`, `react-markdown ^10.1.0`, `@tailwindcss/typography ^0.5.19`, `tailwindcss ^3.4.0`, Web Speech API |
| **Testing** | JUnit 5, Pytest | `spring-boot-starter-test`, `pytest==8.3.5` |
| **Config & Secrets** | `.env`, `.env.example` | `spring.config.import=optional:file:.env[.properties]` (zero hardcoded secrets in `application.properties`) |

---

## 3. Low-Level Design (LLD)

### 3.1 Database Schema & Flyway Migrations
Managed by Flyway (`spring.jpa.hibernate.ddl-auto=validate`):
- **`V1__baseline_existing_tables.sql`**: `users`, `chat_messages`, `achievements`, `user_achievements`, `skills`, `user_skills`, `skill_recommendations`, `user_events`, `user_tasks`, `user_google_tokens`, `rag_app_data`, `rag_knowledge_documents` (with GIN FTS index).
- **`V2__unified_platform_tables.sql`**:
  - Extends `users` with `role`, `streak_days`, `last_streak_date`, `topics_explored`.
  - Creates `integration_providers` (seeds 15 providers: `gmail`, `calendar`, `drive`, `docs`, `sheets`, `tasks`, `contacts`, `slack`, `jira`, `github`, `notion`, `trello`, `teams`, `zoom`, `internal`).
  - Creates `integration_connections` (`access_token_enc`, `refresh_token_enc`, `expires_at`, `scopes`, `status`, `external_account`), migrates legacy `user_google_tokens`, and drops `user_google_tokens`.
  - Creates `department_integrations`, `tool_definitions`, `agent_sessions`, `agent_steps`, `audit_log`, `workflows`, `user_memory` (with `embedding vector(384)` when `pgvector` is installed + `embedding_json JSONB`), and `mcp_servers`.
  - Seeds `"Productivity Streak"` achievement (`CONSECUTIVE_DAYS`, target `7`, `150` pts).

```mermaid
erDiagram
    users ||--o{ chat_messages : "has"
    users ||--o{ user_achievements : "earns"
    achievements ||--o{ user_achievements : "tracks"
    users ||--o{ user_skills : "learns"
    skills ||--o{ user_skills : "enrolled"
    users ||--o{ skill_recommendations : "receives"
    skills ||--o{ skill_recommendations : "recommended"
    users ||--o{ user_events : "schedules"
    users ||--o{ user_tasks : "owns"
    users ||--o{ integration_connections : "connects"
    users ||--o{ agent_sessions : "runs"
    agent_sessions ||--o{ agent_steps : "executes"
    users ||--o{ audit_log : "audits"
    users ||--o{ workflows : "automates"
    users ||--o{ user_memory : "remembers"
```

### 3.2 Spring Boot Packages (`backend/src/main/java/com/company/chatbot/`)
- **Entities (15)**: `User`, `ChatMessage`, `Achievement`, `UserAchievement`, `Skill`, `UserSkill`, `SkillRecommendation`, `UserEvent`, `UserTask`, `IntegrationProvider`, `IntegrationConnection`, `DepartmentIntegration`, `AuditLog`, `Workflow`, `McpServer`.
- **Repositories (15)**: `UserRepository`, `ChatMessageRepository`, `AchievementRepository`, `UserAchievementRepository`, `SkillRepository`, `UserSkillRepository`, `SkillRecommendationRepository`, `UserEventRepository`, `UserTaskRepository`, `IntegrationProviderRepository`, `IntegrationConnectionRepository`, `DepartmentIntegrationRepository`, `AuditLogRepository`, `WorkflowRepository`, `McpServerRepository`.
- **Config (5)**: `CorsConfig` (restricted origins), `SecurityConfig` (stateless JWT + RBAC `/api/admin/**`), `RagWebClientConfig`, `DataInitializer`, `SkillDataInitializer`.
- **Security Filters & Services (4)**: `JwtService`, `JwtAuthenticationFilter`, `RateLimitFilter` (Redis sliding window + in-memory fallback), `RequestIdFilter` (`X-Request-Id` MDC).
- **Services (10)**: `TokenEncryptionService`, `TokenVaultService`, `ChatService`, `GamificationService`, `GoogleOAuthService`, `GoogleDataService`, `RagApiService`, `SkillRecommendationService`, `TaskService`, `EventService`.
- **DTOs (13)**: `AppDataRequest`, `ChatRequest`, `ChatResponse`, `ContextualChatResponse`, `ContextualQueryRequest`, `CreateEventRequest`, `UpdateEventRequest`, `CreateTaskRequest`, `UpdateTaskRequest`, `EmailHelpRequest`, `EmailHelpResponse`, `SuggestionRequest`, `SuggestionResponse`.
- **Controllers (15)**:
  - `AuthController` (`/api/auth`: `POST /register`, `/login`, `/refresh`, `/google`)
  - `AgentController` (`/api/agent`: `POST /message` SSE stream, `POST /steps/{stepId}/approve`, `/reject`, `/undo`)
  - `IntegrationController` (`/api/integrations`: `GET /`, `GET /{provider}/auth-url`, `GET /{provider}/callback`, `DELETE /{provider}`, `POST /mcp`, `GET /mcp`)
  - `AuditController` (`/api/audit`: `GET /`)
  - `WorkflowController` (`/api/workflows`: `GET /`, `POST /`, `PUT /{id}`, `DELETE /{id}`, `POST /{id}/run`)
  - `AdminController` (`/api/admin`: `GET /integrations`, `POST /integrations/department`, `GET /mcp`, `POST /mcp`, `GET /audit`)
  - `InternalVaultController` (`/internal/vault`: `GET /token` protected by `X-Internal-Secret`)
  - `UserController` (`/api/users`), `ChatController` (`/api/chat`), `EnhancedChatController` (`/api/enhanced-chat`), `GamificationController` (`/api/gamification`), `SkillRecommendationController` (`/api/recommendations`), `GoogleOAuthController` (`/api/google`), `GoogleCalendarController` (`/api/google/calendar` with two-way Google Calendar sync), `TaskController` (`/api/tasks`).

### 3.3 Python Agent & RAG Service (`rag-backend/`)
- **Core Modules (`core/`)**:
  - `models.py`: `RiskLevel`, `ToolManifest`, `ToolResult`, `CallContext`, `Connector(ABC)`.
  - `policy_engine.py`: Risk classification (`READ`, `WRITE`, `SENSITIVE`, `BLOCKED`), dynamic escalation (`calendar.create_event` with attendees -> `SENSITIVE`), prompt-injection defense (`untrusted_seen=True` escalates `WRITE` -> `SENSITIVE`), bulk delete & public share blocking, confirmation card builder, and SHA-256 argument redaction.
  - `llm_provider.py`: Pluggable provider (`ollama` `/api/chat` + JSON fallback, `openai`, `gemini`, `anthropic`).
  - `tool_registry.py`: Loads `manifests/catalog.json`, syncs `tool_definitions`, registers MCP tools, filters per-user by `integration_connections`.
  - `embeddings.py`: 384-dim embeddings (Ollama `/api/embeddings` or deterministic trigram projection) + cosine similarity.
  - `agent_orchestrator.py`: Multi-step loop (`AGENT_MAX_STEPS=8`), parallel `READ` execution (`asyncio.gather`), sequential `WRITE`, pause/resume on `SENSITIVE`, 3-attempt exponential backoff retries, Undo registry, `agent_sessions`/`agent_steps`/`audit_log`/`user_memory` persistence, and SSE events (`token`, `tool_start`, `tool_result`, `confirmation_required`, `error`, `done`).
- **Connectors (`connectors/`)**:
  - `google_suite.py`: `GmailConnector`, `CalendarConnector`, `DriveConnector`, `DocsConnector`, `SheetsConnector`, `TasksConnector`, `ContactsConnector`.
  - `third_party.py`: `SlackConnector`, `JiraConnector`, `GitHubConnector`, `NotionConnector`, `TrelloConnector`, `TeamsConnector`, `ZoomConnector`.
  - `internal_connector.py`: `InternalConnector` (`tasks.create_local`, `events.create_local`, `knowledge.ask`, `skills.recommend`, `internal.cross_search`).
  - `mcp_client.py`: `MCPClient` & `MCPConnector` (JSON-RPC `initialize`, `tools/list`, `tools/call`).
- **Endpoints (`main.py`) & Worker (`worker.py`)**:
  - Existing RAG endpoints: `GET /`, `GET /health`, `POST /ask`, `POST /ask-contextual`, `POST /index-app-data`, `DELETE /clear-app-data/{user_id}`, `POST /index-knowledge-base`, `POST /get-suggestions`, `GET /skills`, `POST /recommend`.
  - New Agent endpoints: `POST /agent/run`, `POST /agent/resume`, `POST /agent/undo/{step_id}`, `GET /tools`, `POST /mcp/register`, `POST /workflows/enqueue`.
  - `worker.py`: Consumes Redis `workflow_jobs` queue and runs `AgentOrchestrator.run_stream`.

### 3.4 Frontend (`frontend/`)
- **`frontend/src/services/api.js`**: Axios JWT bearer interceptor + `streamSSE` helper + `authAPI`, `agentAPI`, `integrationsAPI`, `auditAPI`, `workflowsAPI`, `adminAPI`, `userAPI`, `chatAPI`, `enhancedChatAPI`, `gamificationAPI`, `recommendationAPI`, `googleAPI`, `taskAPI`.
- **`frontend/src/components/`**:
  - `ChatSection.jsx`: Streaming responses, collapsible Agent Steps timeline, Confirmation Card (editable JSON args + Approve/Reject), Result links + Undo button, slash command palette (`/`), and Web Speech API voice input.
  - Modals: `IntegrationsModalContent.jsx` (provider tiles + MCP registration), `AuditLogModalContent.jsx`, `WorkflowsModalContent.jsx`, `AdminModalContent.jsx`.
  - Bento Dashboard, Auth (`Login.jsx`, `Register.jsx`), Gamification (`Achievements*`, `Leaderboard*`), Skills (`Recommendations*`), Priority Updates (`PriorityUpdates*`), and Email/Meeting/Calendar/Task modals.

---

## 4. Verification & Test Coverage
- **Java Unit & Security Tests** ([PlatformCoreTests.java](../backend/src/test/java/com/company/chatbot/PlatformCoreTests.java)): `mvn -B -f backend/pom.xml test` — AES-GCM-256 encryption round-trip, JWT generation & validation, and unauthenticated `/api/agent/message` `401` check.
- **Python Agent & Connector Tests** ([test_agent_platform.py](../rag-backend/tests/test_agent_platform.py), [test_connectors_and_policy.py](../rag-backend/tests/test_connectors_and_policy.py)): `pytest rag-backend/tests -v`.
- **Frontend Production Build & Smoke Test**: `npm --prefix frontend run build` and `npm --prefix frontend test`.
