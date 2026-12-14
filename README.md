# Nexora AI – Employee AI Assistant (`S5project`)

## What Is This Project?

**Nexora AI – Employee AI Assistant** (`S5project`) is a full-stack, containerized AI workplace assistant that enables employees to interact with **Google Workspace**, **third-party SaaS tools**, **Model Context Protocol (MCP) servers**, and **internal knowledge & learning systems** from a single conversational interface.

Instead of switching between separate apps for email, calendar, tasks, tickets, and internal documentation, users can ask the AI assistant in natural language (or via voice/slash commands) to search information, summarize updates, and execute multi-step actions safely.

### Key Capabilities

- **Multi-Step AI Agent & RAG (`rag-backend`)**:
  - Orchestrates tool calls across connected apps with parallel `READ` execution, sequential `WRITE` execution, automatic retries, and **SSE token/event streaming**.
  - **Policy Engine & Human-in-the-Loop Safety**: Classifies actions into `READ`, `WRITE`, `SENSITIVE`, and `BLOCKED`, pausing for editable user confirmation cards before sensitive or untrusted operations and supporting **Undo** for reversible steps.
  - **Hybrid Knowledge & Memory**: Combines PostgreSQL Full-Text Search (FTS) with `pgvector` embeddings (`user_memory` and `rag_knowledge_documents`).
  - **Pluggable LLM Support**: Runs locally with **Ollama** (`llama3.2:latest` by default) or connects to **OpenAI**, **Google Gemini**, or **Anthropic Claude**.
- **Enterprise Core API & Security (`backend`)**:
  - **JWT Authentication & RBAC**: Stateless access/refresh tokens and role-based access control (`/api/admin/**`).
  - **AES-GCM-256 Token Vault**: Encrypts per-user OAuth2 access/refresh tokens at rest and exposes them internally only via `X-Internal-Secret`.
  - **Audit Trail, Workflows & Gamification**: Logs agent actions, runs scheduled/queued background workflows via Redis, and tracks employee learning streaks, achievements, skill recommendations, and leaderboards.
- **Modern Web UI (`frontend`)**:
  - React 18 + Vite + Tailwind CSS single-page app featuring streaming chat, collapsible agent execution steps, interactive confirmation cards, Bento dashboard, integrations manager, workflow builder, audit log viewer, admin console, and Web Speech API voice input.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 18, Vite 5, Tailwind CSS 3, Axios, React Router 6, React Markdown, Lucide Icons, Vitest, Nginx |
| **Core Backend** | Java 17, Spring Boot 3.3.5 (Web, WebFlux, Data JPA, Security, Data Redis, WebSocket, Actuator), Flyway, JJWT, Lombok |
| **Agent & RAG** | Python, FastAPI, Uvicorn, HTTPX, psycopg3 (`pgvector` + FTS), Redis worker, Pytest |
| **Data & Inference** | PostgreSQL 16 (`pgvector/pgvector:pg16`), Redis 7, Ollama (or OpenAI / Gemini / Anthropic) |

---

## Folder Structure

```text
S5project/
├── backend/                              # Java Core API (Spring Boot 3.3.5, port 8081)
│   ├── Dockerfile                        # Multi-stage Maven + Temurin JRE 17 image
│   ├── pom.xml                           # Maven dependencies & plugins
│   └── src/
│       ├── main/
│       │   ├── java/com/company/chatbot/
│       │   │   ├── config/               # Security, CORS, WebClient, data initializers
│       │   │   ├── controller/           # 15 REST & SSE controllers (auth, agent, integrations, admin, etc.)
│       │   │   ├── dto/                  # Request/response DTOs
│       │   │   ├── entity/               # JPA entities (users, tokens, workflows, audit_log, etc.)
│       │   │   ├── repository/           # Spring Data JPA repositories
│       │   │   ├── security/             # JWT service/filter, Redis rate limiter, request ID filter
│       │   │   ├── service/              # TokenVault (AES-GCM), Chat, Gamification, Google OAuth/Data, etc.
│       │   │   └── EmployeeChatbotApplication.java
│       │   └── resources/
│       │       ├── application.properties
│       │       └── db/migration/         # Flyway SQL migrations (V1, V2, V3)
│       └── test/                         # JUnit 5 tests
├── rag-backend/                          # Python Agent Orchestrator & RAG Service (FastAPI, port 8000)
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── main.py                           # FastAPI app (/agent/*, /ask*, /tools, /mcp/*, /workflows/*)
│   ├── worker.py                         # Redis background worker consuming workflow_jobs
│   ├── core/                             # AgentOrchestrator, PolicyEngine, ToolRegistry, LLMProvider, embeddings
│   ├── connectors/                       # Google Suite, 3rd-party SaaS (Slack, Jira, GitHub, etc.), Internal, MCP
│   ├── manifests/
│   │   └── catalog.json                  # Tool definitions & risk metadata
│   └── tests/                            # Pytest suite
├── frontend/                             # React 18 Web UI (Vite dev :3000 / Nginx prod :3000)
│   ├── Dockerfile
│   ├── nginx.conf                        # Serves SPA & proxies /api/* to Spring Boot
│   ├── package.json
│   ├── vite.config.js
│   └── src/
│       ├── components/                   # ChatSection, Bento Dashboard, Modals (Integrations, Workflows, Audit, Admin)
│       ├── i18n/                         # Localization files
│       ├── services/                     # Axios client & SSE streaming helpers
│       ├── App.jsx
│       └── main.jsx
├── docs/                                 # Architecture, deployment, and UI/UX documentation
├── scripts/                              # Helper scripts (test-api.bat, check-theme.mjs)
├── compose.yaml                          # Full 8-service Docker Compose stack
├── compose.dev-tools.yml                 # Optional standalone Postgres & SonarQube
├── .env.example                          # Environment variable template
└── README.md
```

---

## Prerequisites

- **For Docker Run (Recommended):**
  - [Docker Desktop](https://www.docker.com/products/docker-desktop/) or Docker Engine with **Compose v2**
  - Sufficient disk space & RAM for container images and the local Ollama model (e.g., `llama3.2:latest`)
- **For Local Development (without Docker for app services):**
  - **Java 17** and **Maven**
  - **Python 3.11+** and `pip`
  - **Node.js 18+** and `npm`
  - **PostgreSQL 16** (with `pgvector` extension) and **Redis 7**
  - **Ollama** running locally (or an API key for OpenAI / Gemini / Anthropic)

---

## Environment Configuration (`.env`)

Before starting the project, create `.env` from `.env.example`:

```powershell
# PowerShell
Copy-Item .env.example .env
```

```bash
# macOS / Linux
cp .env.example .env
```

Update the required values in `.env` (never commit `.env` to Git):

| Variable | Description |
| :--- | :--- |
| `POSTGRES_PASSWORD`, `SPRING_DATASOURCE_PASSWORD` | Strong database password (must match) |
| `JWT_SECRET` | Random secret (at least 32 bytes / hex string) for signing JWTs |
| `TOKEN_ENC_KEY` | Base64-encoded 32-byte key for AES-GCM-256 Token Vault encryption |
| `INTERNAL_VAULT_SECRET` | Shared secret between `rag`/`worker` and `api` (`/internal/vault/token`) |
| `LLM_PROVIDER`, `LLM_MODEL`, `LLM_API_KEY` | Defaults to `ollama` / `llama3.2:latest` (set `LLM_API_KEY` if using `openai`, `gemini`, or `anthropic`) |
| `GOOGLE_OAUTH_*`, `SLACK_*`, `JIRA_*`, `GITHUB_*`, etc. | Optional OAuth2 client IDs/secrets for external integrations |

---

## How to Run the Project

### Option 1: Docker Compose (Recommended)

`compose.yaml` orchestrates **8 services**: `postgres`, `redis`, `ollama`, `model-init`, `rag`, `api`, `frontend`, and `worker`.

1. **Build and start all services:**
   ```bash
   docker compose --env-file .env -f compose.yaml up --build -d
   ```
   *(First startup pulls the configured Ollama model via `model-init`, which may take a few minutes depending on network speed.)*

2. **Check service status and logs:**
   ```bash
   docker compose --env-file .env -f compose.yaml ps
   docker compose --env-file .env -f compose.yaml logs -f model-init rag api frontend
   ```

3. **Open the application:**
   - **Web UI:** [http://localhost:3000](http://localhost:3000)
   - **API Health Check (via Nginx proxy):** [http://localhost:3000/api/chat/health](http://localhost:3000/api/chat/health)

4. **Stop the stack (preserves database & model volumes):**
   ```bash
   docker compose --env-file .env -f compose.yaml down
   ```

---

### Option 2: Local Development (Running Services Individually)

1. **Ensure PostgreSQL (`pgvector`), Redis, and Ollama are running** and configured in `.env` (using `localhost` hostnames for local runs).

2. **Start the Java Core API (`backend` on port `8081`):**
   ```bash
   mvn -f backend/pom.xml spring-boot:run
   ```

3. **Start the Python Agent & RAG Service (`rag-backend` on port `8000`):**
   ```bash
   cd rag-backend
   pip install -r requirements.txt
   uvicorn main:app --host 0.0.0.0 --port 8000 --reload
   ```
   *(Optional)* In another terminal, start the background workflow worker:
   ```bash
   cd rag-backend
   python worker.py
   ```

4. **Start the Frontend (`frontend` on port `3000`):**
   ```bash
   npm --prefix frontend install
   npm --prefix frontend run dev
   ```
   Vite serves the UI at [http://localhost:3000](http://localhost:3000) and proxies `/api/*` requests to `http://localhost:8081`.

---

## Running Tests & Builds

- **Backend (Java / JUnit 5):**
  ```bash
  mvn -B -f backend/pom.xml test
  ```
- **Agent & RAG Service (Python / Pytest):**
  ```bash
  pytest rag-backend/tests -v
  ```
- **Frontend (Vitest & Production Build):**
  ```bash
  npm --prefix frontend test
  npm --prefix frontend run build
  ```

---

## Additional Documentation

- [Architecture & Design (HLD, LLD, Features, Tech Stack)](docs/ARCHITECTURE_AND_DESIGN.md)
- [Deployment & Scale Readiness Guide](docs/DEPLOYMENT_GUIDE.md)
- [Project Complete Guide](docs/PROJECT_COMPLETE_GUIDE.md)
- [Project Functionality Report](docs/PROJECT_FUNCTIONALITY_REPORT.md)
- [Frontend Redesign Specs](docs/FRONTEND_REDESIGN_SPECS.md)
- [Frontend UI Design Proposal](docs/FRONTEND_UI_DESIGN_PROPOSAL.md)
