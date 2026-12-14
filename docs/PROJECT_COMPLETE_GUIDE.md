# Nexora AI – Employee AI Assistant (`S5project`) — Complete Architecture, Workflows & Operations Guide

This document provides a complete reference for **Nexora AI – Employee AI Assistant** (`S5project`): all services and features, High-Level Design (HLD), Low-Level Design (LLD), folder structure, per-service workflows, tools & technologies, and how the project runs end to end.

---

## 1. All Services & Features

The platform orchestrates **8 containerized services** in [`compose.yaml`](../compose.yaml):

| Service | Runtime / Port | Key Features |
| :--- | :--- | :--- |
| **`frontend`** | React 18 + Vite + Tailwind + Nginx (`:3000` → `:80`) | Streaming SSE chat, collapsible Agent Steps timeline, Human-in-the-Loop confirmation cards (editable JSON args), Undo buttons, slash commands (`/`), Web Speech API voice input, Bento Dashboard, Integrations & MCP registration modal, Workflows modal, Audit Log modal, Admin Console, Gamification (achievements & leaderboard), Skill Recommendations, Calendar/Tasks/Email modals. |
| **`api`** | Spring Boot 3.3.5 / Java 17 (`:8081`) | Stateless JWT auth + RBAC (`/api/admin/**`), AES-GCM-256 Token Vault (`TokenVaultService`), OAuth2 callbacks for Google & SaaS providers, SSE relay (`AgentController`), Flyway DB migrations (`V1`–`V3`), Redis sliding-window rate limiting (`RateLimitFilter`), Audit logging, Workflows CRUD + Redis job enqueueing, Gamification & streak tracking, Tasks/Events/Calendar sync. |
| **`rag`** | Python + FastAPI + Uvicorn (`:8000`) | Multi-step `AgentOrchestrator` (`AGENT_MAX_STEPS=8`), `PolicyEngine` (`READ`/`WRITE`/`SENSITIVE`/`BLOCKED` + prompt-injection escalation), `ToolRegistry` (65 built-in tools + dynamic MCP tools), pluggable `LLMProvider` (Ollama, OpenAI, Gemini, Anthropic), 384-dim embeddings + hybrid FTS/`pgvector` RAG, Undo registry. |
| **`worker`** | Python (`worker.py`) | Consumes `workflow_jobs` from Redis via `BLPOP` and executes scheduled/queued prompts headlessly through `AgentOrchestrator.run_stream`. |
| **`ollama`** | Ollama (`:11434`) | Local LLM inference server (default `llama3.2:latest`) for chat/tool-calling and embeddings, backed by persistent `ollama_data` volume. |
| **`model-init`** | Ollama Init Container (one-shot) | Waits for `ollama` healthcheck, pulls `${OLLAMA_MODEL:-llama3.2:latest}`, and exits cleanly. |
| **`postgres`** | PostgreSQL 16 + `pgvector` (`:5432`) | Stores relational entities, JSONB metadata, GIN full-text search indexes (`rag_knowledge_documents`), and 384-dim `pgvector` embeddings (`user_memory`). |
| **`redis`** | Redis 7 Alpine (`:6379`) | Stores `workflow_jobs` queue (`api` → `worker`) and per-user sliding-window rate-limit counters. |

*(Optional dev tools in [`compose.dev-tools.yml`](../compose.dev-tools.yml): standalone `postgres-db` and `sonarqube:lts` on `:9000`.)*

---

## 2. High-Level Design (HLD)

```mermaid
flowchart LR
    User["User Browser (:3000)"] -->|"HTTP / Web Speech"| Nginx["Nginx (frontend:80)"]
    Nginx -->|"/api/* (SSE + REST, 320s timeout)"| API["Spring Boot API (:8081)"]

    subgraph Core["Spring Boot Core"]
        API --> Filters["RequestIdFilter -> RateLimitFilter -> JwtAuthenticationFilter"]
        Filters --> Controllers["17 REST & SSE Controllers"]
        Controllers --> Vault["TokenVaultService (AES-GCM-256)"]
    end

    API -->|"JPA + Flyway"| PG["PostgreSQL 16 + pgvector (:5432)"]
    API -->|"Rate Limit & workflow_jobs"| Redis["Redis 7 (:6379)"]
    API -->|"WebClient HTTP/SSE"| RAG["FastAPI Agent & RAG (:8000)"]

    subgraph Agent["Python Agent & RAG (rag-backend)"]
        RAG --> Orch["AgentOrchestrator (SSE Loop, Retries, Undo)"]
        Orch --> Policy["PolicyEngine (READ/WRITE/SENSITIVE/BLOCKED)"]
        Orch --> Reg["ToolRegistry (65 Catalog Tools + MCP)"]
        Orch --> LLM["LLMProvider (Ollama/OpenAI/Gemini/Anthropic)"]
        Orch --> Conn["Connectors (Google Suite, 3rd-Party, Internal, MCP)"]
        Conn -->|"X-Internal-Secret /internal/vault/token"| Vault
    end

    Conn -->|"OAuth2 Tokens"| Ext["Google, Slack, Jira, GitHub, Notion, Trello, Teams, Zoom, MCP"]
    RAG -->|"psycopg3 Pool (FTS + pgvector)"| PG
    LLM --> Ollama["Ollama (:11434) / Cloud LLMs"]
    Worker["Python Worker (worker.py)"] -->|"BLPOP workflow_jobs"| Redis
    Worker --> Orch
```

---

## 3. Low-Level Design (LLD)

### 3.1 Database Schema (Flyway Migrations)
Managed by Flyway in `backend/src/main/resources/db/migration/` (`spring.jpa.hibernate.ddl-auto=validate`):

1. **`V1__baseline_existing_tables.sql`**:
   - Core tables: `users`, `chat_messages`, `achievements`, `user_achievements`, `skills`, `user_skills`, `skill_recommendations`, `user_events`, `user_tasks`, `user_google_tokens`, `rag_app_data`, `rag_knowledge_documents` (with GIN FTS index).
2. **`V2__unified_platform_tables.sql`**:
   - Extends `users` with `role`, `streak_days`, `last_streak_date`, `topics_explored`.
   - Creates `integration_providers` (seeds 15 providers: `gmail`, `calendar`, `drive`, `docs`, `sheets`, `tasks`, `contacts`, `slack`, `jira`, `github`, `notion`, `trello`, `teams`, `zoom`, `internal`).
   - Creates `integration_connections` (`access_token_enc`, `refresh_token_enc`, `expires_at`, `scopes`, `status`, `external_account`), migrates `user_google_tokens`, and drops `user_google_tokens`.
   - Creates `department_integrations`, `tool_definitions`, `agent_sessions`, `agent_steps`, `audit_log`, `workflows`, `user_memory` (`vector(384)` + `embedding_json`), and `mcp_servers`.
   - Seeds the `"Productivity Streak"` achievement (`CONSECUTIVE_DAYS`, target `7`, `150` pts).
3. **`V3__ui_parity.sql`**:
   - Adds `locale`, `timezone`, `preferences` (`JSONB`) and case-insensitive unique email index (`idx_users_email_lower`) to `users`.
   - Creates `departments` (9 seeded: Engineering, Product, Design, Sales, Marketing, Human Resources, Finance, Operations, General) and `password_reset_tokens`.
   - Adds `conversation_id` to `chat_messages`, `undo_expires_at` to `agent_steps`, and `last_used_at` to `integration_connections`.

### 3.2 Spring Boot Core (`backend/src/main/java/com/company/chatbot/`)
- **17 Controllers**: `AuthController`, `AgentController`, `IntegrationController`, `AuditController`, `WorkflowController`, `AdminController`, `InternalVaultController`, `UserController`, `ChatController`, `EnhancedChatController`, `GamificationController`, `SkillRecommendationController`, `GoogleOAuthController`, `GoogleCalendarController`, `TaskController`, `DepartmentController`, `StatusController`.
- **10 Services**: `TokenEncryptionService`, `TokenVaultService`, `ChatService`, `GamificationService`, `GoogleOAuthService`, `GoogleDataService`, `RagApiService`, `SkillRecommendationService`, `TaskService`, `EventService`.
- **4 Security/Filter Components**: `JwtService`, `JwtAuthenticationFilter`, `RateLimitFilter` (Redis sliding window + in-memory fallback), `RequestIdFilter` (`X-Request-Id` MDC).
- **17 Entities & 17 Repositories** mapping all Flyway tables.

### 3.3 Python Agent & RAG (`rag-backend/`)
- **`core/models.py`**: `RiskLevel`, `ToolManifest`, `ToolResult`, `CallContext`, `Connector(ABC)`.
- **`core/policy_engine.py`**:
  - Classifies risk: `READ`, `WRITE`, `SENSITIVE`, `BLOCKED`.
  - Dynamic escalation: `calendar.create_event` with attendees → `SENSITIVE`; `untrusted_seen=True` (prompt-injection defense) escalates `WRITE` → `SENSITIVE`.
  - Blocks bulk deletes and public shares.
  - SHA-256 redacts sensitive arguments for audit logs and builds confirmation cards.
- **`core/agent_orchestrator.py`**:
  - Runs up to `AGENT_MAX_STEPS` (8) iterations.
  - Executes `READ` tools in parallel (`asyncio.gather`), `WRITE` sequentially, and pauses on `SENSITIVE` for human approval.
  - Retries transient failures (3 attempts with exponential backoff) and maintains an Undo registry.
  - Emits SSE events: `token`, `tool_start`, `tool_result`, `confirmation_required`, `error`, `done`.
- **`core/tool_registry.py`**: Loads `manifests/catalog.json`, syncs `tool_definitions`, registers MCP tools, and filters tools per user by active `integration_connections`.
- **`core/embeddings.py` & `core/llm_provider.py`**: 384-dim embeddings (Ollama `/api/embeddings` with deterministic trigram fallback) + pluggable LLM adapter.

---

## 4. Folder Structure

```text
S5project/
├── .env / .env.example
├── compose.yaml                  # Main 8-service Docker Compose stack
├── compose.dev-tools.yml         # Optional local Postgres + SonarQube
├── README.md
├── backend/                      # Spring Boot 3.3.5 (Java 17)
│   ├── Dockerfile
│   ├── pom.xml
│   └── src/main/
│       ├── java/com/company/chatbot/
│       │   ├── config/           # CorsConfig, SecurityConfig, RagWebClientConfig, initializers
│       │   ├── controller/       # 17 REST & SSE controllers
│       │   ├── dto/              # 13 request/response DTOs
│       │   ├── entity/           # 17 JPA entities
│       │   ├── repository/       # 17 Spring Data JPA repositories
│       │   ├── security/         # JwtService, JwtAuthenticationFilter, RateLimitFilter, RequestIdFilter
│       │   └── service/          # 10 business & vault services
│       └── resources/
│           ├── application.properties
│           └── db/migration/     # V1, V2, V3 Flyway SQL migrations
├── rag-backend/                  # FastAPI Agent & RAG (Python)
│   ├── Dockerfile
│   ├── main.py                   # FastAPI app (RAG + Agent + MCP endpoints)
│   ├── worker.py                 # Redis BLPOP background workflow consumer
│   ├── requirements.txt
│   ├── core/                     # agent_orchestrator, policy_engine, tool_registry, llm_provider, embeddings, models
│   ├── connectors/               # google_suite, third_party, internal_connector, mcp_client
│   ├── manifests/catalog.json    # 65 tool manifests across 15 providers
│   └── tests/                    # Pytest suite
├── frontend/                     # React 18 + Vite + Tailwind + Nginx
│   ├── Dockerfile & nginx.conf
│   ├── package.json
│   └── src/
│       ├── App.jsx / main.jsx
│       ├── services/api.js       # Axios JWT client + streamSSE + API modules
│       ├── i18n/strings.js
│       └── components/
│           ├── auth/             # Login, Register
│           ├── dashboard/        # Dashboard, ChatSection, InspectorPanel, Achievements, Leaderboard, etc.
│           ├── modals/           # Integrations, Workflows, AuditLog, Admin, Calendar/Task/Email modals
│           └── shell/            # HeaderBar, NavRail, CommandBar, BottomTabBar
├── docs/                         # Architecture, Deployment, Redesign & Functionality docs
└── scripts/                      # check-theme.mjs, test-api.bat
```

---

## 5. Workflows of Each Service

### 5.1 Frontend (`frontend`)
1. User signs in (`/api/auth/login` or Google OAuth) and stores the JWT.
2. User submits a prompt (text, `/` slash command, or Web Speech voice input) via `streamSSE` to `POST /api/agent/message`.
3. UI streams `token`, `tool_start`, and `tool_result` events into `ChatSection.jsx`.
4. When `confirmation_required` arrives, UI pauses and renders an editable JSON Confirmation Card; user clicks **Approve** (`/api/agent/steps/{stepId}/approve`) or **Reject** (`/reject`), or later triggers **Undo** (`/undo`).

### 5.2 Core API (`api`)
1. Incoming requests pass through `RequestIdFilter` (`X-Request-Id`) → `RateLimitFilter` (Redis sliding window) → `JwtAuthenticationFilter`.
2. `AgentController` relays SSE streams to `rag:8000/agent/run`, `/agent/resume`, and `/agent/undo/{step_id}`.
3. `InternalVaultController` (`GET /internal/vault/token`) verifies `X-Internal-Secret`, decrypts the user's OAuth token via AES-GCM-256 (`TokenVaultService`), and returns it to `rag` / `worker`.
4. `WorkflowController` (`POST /api/workflows/{id}/run`) enqueues workflow jobs onto Redis list `workflow_jobs`.

### 5.3 Agent & RAG (`rag`)
1. Loads the user's active `integration_connections` from PostgreSQL and filters `ToolRegistry`.
2. Retrieves relevant `user_memory` (384-d `pgvector`) and `rag_knowledge_documents` (FTS).
3. Iterates up to `AGENT_MAX_STEPS` (8):
   - `LLMProvider` proposes tool calls or final text.
   - `PolicyEngine` evaluates risk (`READ` parallel, `WRITE` sequential, `SENSITIVE` pause for approval, `BLOCKED` deny).
   - Connectors fetch OAuth tokens from `api`'s `/internal/vault/token` when needed and execute external/internal calls.
   - Execution traces are persisted in `agent_sessions`, `agent_steps`, and `audit_log`.

### 5.4 Background Worker (`worker`)
1. Runs an infinite loop calling `redis.blpop("workflow_jobs", timeout=5)`.
2. Parses `user_id` and `prompt_or_steps` from the job payload.
3. Executes `AgentOrchestrator.run_stream(...)` headlessly.

---

## 6. Tools & Technologies Used

### 6.1 Stack & Infrastructure Tools
- **Java 17 & Spring Boot 3.3.5**: Core REST/SSE API, Spring Security, JPA/Hibernate, WebFlux `WebClient`, Actuator + Micrometer Prometheus metrics.
- **JJWT (`0.12.6`), BCrypt, Java JCE (`AES/GCM/NoPadding`)**: Authentication and 256-bit OAuth token encryption at rest.
- **Flyway**: Versioned PostgreSQL migrations (`V1`–`V3`).
- **Python, FastAPI, Uvicorn, HTTPX, `psycopg[binary,pool]`**: Async agent runtime, SSE streaming, and connection-pooled Postgres/`pgvector` queries.
- **PostgreSQL 16 (`pgvector`) & Redis 7**: Relational/vector/FTS storage + rate limiting and `workflow_jobs` queue.
- **Ollama / OpenAI / Gemini / Anthropic**: Pluggable LLM inference.
- **React 18, Vite, Tailwind CSS, Axios, Lucide Icons, `react-markdown`, Web Speech API**: Frontend SPA and voice input.
- **Docker Compose & Nginx**: Multi-container orchestration and reverse proxy (`proxy_buffering off`, 320s SSE timeout).
- **Testing & Quality**: JUnit 5 (`backend`), Pytest (`rag-backend`), Vitest (`frontend`), SonarQube (`compose.dev-tools.yml`).

### 6.2 Agent Tool Catalog (**65 Built-in Tools across 15 Providers** + MCP)
Defined in [`rag-backend/manifests/catalog.json`](../rag-backend/manifests/catalog.json):

- **Google Workspace (35 tools)**:
  - `gmail` (9): `gmail.search`, `gmail.read`, `gmail.summarize_thread`, `gmail.draft`, `gmail.send`, `gmail.reply`, `gmail.label`, `gmail.archive`, `gmail.trash`
  - `calendar` (6): `calendar.list_events`, `calendar.find_free_slots`, `calendar.create_event`, `calendar.update_event`, `calendar.delete_event`, `calendar.add_meet_link`
  - `drive` (7): `drive.search`, `drive.read_file`, `drive.create_folder`, `drive.upload`, `drive.share`, `drive.move`, `drive.delete`
  - `docs` (4): `docs.create`, `docs.read`, `docs.append`, `docs.replace_text`
  - `sheets` (4): `sheets.read_range`, `sheets.append_rows`, `sheets.update_range`, `sheets.create`
  - `tasks` (4): `tasks.list`, `tasks.create`, `tasks.complete`, `tasks.delete`
  - `contacts` (1): `contacts.search`
- **Third-Party SaaS (19 tools)**:
  - `slack` (4): `slack.list_channels`, `slack.search_messages`, `slack.post_message`, `slack.dm`
  - `jira` (5): `jira.search_issues`, `jira.get_issue`, `jira.create_issue`, `jira.comment`, `jira.transition`
  - `github` (5): `github.list_repos`, `github.list_prs`, `github.get_pr`, `github.create_issue`, `github.comment`
  - `notion` (4): `notion.search`, `notion.read_page`, `notion.create_page`, `notion.append_block`
  - `trello` (2): `trello.list_boards`, `trello.create_card`
  - `teams` (2): `teams.list_channels`, `teams.post_message`
  - `zoom` (2): `zoom.list_meetings`, `zoom.create_meeting`
- **Internal Platform (6 tools)**:
  - `internal` (6): `tasks.create_local`, `events.create_local`, `knowledge.ask`, `skills.recommend`, `internal.cross_search`, `digest.today`
- **MCP Servers**: Any external JSON-RPC MCP server registered via `/api/integrations/mcp` or `/api/admin/mcp` dynamically adds its tools to `ToolRegistry`.

---

## 7. How the Project Runs & End-to-End Flow

### 7.1 Container Startup Sequence (`docker compose up --build`)
1. `postgres` and `redis` start and pass healthchecks (`pg_isready`, `redis-cli ping`).
2. `ollama` starts → `model-init` pulls `${OLLAMA_MODEL:-llama3.2:latest}` and exits.
3. `rag` (`:8000`) starts once `postgres`, `redis`, and `model-init` are ready.
4. `api` (`:8081`) starts once `postgres`, `redis`, and `rag` are healthy; runs Flyway migrations (`V1`–`V3`) and data initializers.
5. `frontend` (`:3000`) and `worker` start once `api` is healthy.
6. Open **`http://localhost:3000`** (after copying `.env.example` to `.env` and setting secrets).

### 7.2 Local Development & Test Commands
- **Java Backend**: `mvn -B -f backend/pom.xml test` (or `cd backend && mvn spring-boot:run`)
- **Python Agent & RAG**: `pytest rag-backend/tests -v`
- **Frontend**: `npm --prefix frontend run build` and `npm --prefix frontend test`

### 7.3 End-to-End Request Flow
```mermaid
sequenceDiagram
    participant U as Browser (React)
    participant N as Nginx (:3000)
    participant A as Spring Boot API (:8081)
    participant R as FastAPI Agent (:8000)
    participant L as Ollama / LLM
    participant G as External API (e.g. Gmail/Calendar)

    U->>N: POST /api/agent/message (JWT)
    N->>A: Proxy /api/* (SSE)
    A->>R: POST /agent/run
    R->>L: Prompt + User's Available Tools
    L-->>R: Tool Call: gmail.search (READ, untrusted_output=true)
    R->>A: GET /internal/vault/token (X-Internal-Secret)
    A-->>R: Decrypted OAuth Token
    R->>G: Search Gmail
    G-->>R: Email results (untrusted_seen=True)
    R->>L: Observe email results
    L-->>R: Tool Call: calendar.create_event (WRITE -> escalated to SENSITIVE)
    R-->>U: SSE: confirmation_required (stepId, args)
    U->>A: POST /api/agent/steps/{stepId}/approve
    A->>R: POST /agent/resume
    R->>G: Create Calendar Event
    G-->>R: Event created
    R-->>U: SSE: tool_result + token + done
```
