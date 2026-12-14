# Project Functionality and Verification Report

**Project:** Employee Learning Chatbot  
**Assessment date:** 2026-12-11  
**Scope:** Source inventory, prior local runtime evidence, and implementation updates in this work session. This is not a penetration test or a complete end-to-end test suite.

## Executive summary

The project is a React dashboard backed by a Spring Boot API, PostgreSQL, a FastAPI chat service, and an Ollama model. Prior checks confirmed a successful frontend production build, responsive local API/RAG/Ollama endpoints, and a non-empty answer to the Gmail inbox question. The implementation now includes PostgreSQL persistence for RAG app data, PostgreSQL full-text knowledge-document retrieval, and RAG suggestions/recommendation routes. The updated Docker deployment has not been built or started in this environment.

Some features remain unverified or incomplete. Contextual chat was tested without app data. Full-text retrieval is implemented, but no project knowledge corpus is supplied or verified; vector/embedding retrieval is not implemented. Suggestions and recommendations now have RAG endpoints, but their integrated Spring/UI flows have not been retested. Google OAuth/Gmail/Calendar flows were not exercised end-to-end.

**Most urgent concern:** account passwords are returned as part of the user object and compared in the browser as plaintext. Do not expose this application to other users or the public until authentication and authorization are redesigned. The Compose frontend is bound to loopback by default as a precaution, not as a substitute for authentication.

## Functionality inventory

| Feature | What is present | Status | Evidence / limitation |
|---|---|---|---|
| Frontend dashboard | Dashboard UI, user stats, recent chat, achievements, leaderboard, recommendations, tasks, priority updates and Google digest state | **Partially verified** | Frontend at `http://localhost:3000/` returned HTTP 200; production build succeeded. Full browser journeys were not tested. |
| Registration and login | Registration and login screens; user create, lookup and login-recording endpoints | **Implemented, insecure** | Login fetches a user record and compares `userData.password` in the browser. The API serializes the `User` entity, which contains the password field. No Spring Security dependency or authorization configuration was found. |
| Chat with AI | Standard chat endpoint calls RAG `/ask`; responses are saved as chat history and award points | **Partially verified** | The RAG service and Ollama were healthy. The current RAG `/ask-contextual` returned a non-empty answer to “How do I organize my Gmail inbox effectively?” through the direct running RAG API. A full chat submission through Spring was not performed because it persists a message and awards points. |
| Contextual chat and app-data indexing | Contextual route, user-scoped app-data indexing and clearing exist in the RAG backend | **Implemented; integration not fully reverified** | RAG app data is now stored in PostgreSQL rather than process memory. Earlier request evidence returned `has_app_data=false` and `context_used=0`; indexing, restart persistence and isolation need fresh end-to-end tests. |
| Knowledge-base answers | PostgreSQL full-text document index and contextual retrieval are implemented in RAG | **Partially implemented** | Retrieval is lexical PostgreSQL full-text search, not vector/embedding retrieval. A document corpus is not provided or confirmed indexed, so grounded answer quality remains unverified. |
| Chat suggestions | Java API and UI can request contextual suggestions | **Endpoint implemented; integrated flow unverified** | The RAG `/get-suggestions` route is now present and returns context-sensitive suggestion text. Spring/UI contract and failure behavior need regression testing. |
| Skill recommendations and skill tracking | API supports generating/dismissing recommendations, listing skills, starting a skill and updating proficiency | **Endpoint implemented; integrated flow unverified** | RAG `/recommend` now returns keyword-scored suggestions from its built-in skill catalog. This is rule-based, not a trained or semantic recommendation model; verify the Spring request/response contract and persistence. |
| Tasks | Create, list, update, complete, delete and count task endpoints; dashboard task UI | **Implemented; not fully flow-tested** | Routes and service code exist. No create/update/delete flow was run because it would change database records. |
| Calendar/events | Local event create, list, upcoming, update and delete endpoints; event UI | **Implemented; not fully flow-tested** | Routes and service code exist. These local events are distinct from proving Google Calendar OAuth/sync works. |
| Gmail and Google Calendar connection | OAuth URL/callback, saved Google tokens and critical digest fetching | **Unverified** | OAuth depends on valid Google Cloud credentials, redirect URI configuration, consent and user tokens. No OAuth login or live Gmail/Calendar read was attempted. |
| Gamification | Points, user stats, achievements, completed achievements and leaderboard | **Partially verified** | Achievements endpoint returned HTTP 200. Chat-driven point awarding and achievement progression were not exercised end-to-end. |
| Database-backed catalogs | Achievements and skills listing | **Verified at endpoint level** | Both `GET /api/gamification/achievements` and `GET /api/recommendations/skills` returned HTTP 200. This confirms those reads responded, not all database operations. |

## Verification evidence

| Check | Result |
|---|---|
| Frontend `npm run build` in `frontend` | **PASS** — Vite production build completed |
| Clean frontend dependency install and build in isolated copy | **PASS** — `npm ci` and `npm run build` completed |
| Frontend `npm audit` | **FAIL** — 6 high and 3 moderate advisories, including Axios, React Router, PostCSS and Vite |
| RAG backend focused unit tests | **PASS** — 7 tests passed after the RAG implementation changes |
| Frontend root `http://localhost:3000/` | **PASS** — HTTP 200 |
| Spring chat health `GET /api/chat/health` | **PASS** — `running` |
| Spring RAG health `GET /api/enhanced-chat/rag-health` | **PASS** — `healthy` |
| RAG `GET /health` | **PASS** — model healthy; health response reported 5 app-data items at check time |
| Ollama `GET /api/tags` | **PASS** — configured local model was available |
| Exact Gmail inbox question sent to RAG `/ask-contextual` | **PASS for general answer** — non-empty answer; no app context used |
| Suggestions and recommendation RAG routes | **IMPLEMENTED; not reverified end-to-end** |
| Frontend browser workflows / Google OAuth / Gmail and Calendar reads | **NOT TESTED** |
| Java compile and Java test suite | **NOT VERIFIED** — Maven is unavailable in this environment and no Maven wrapper was found |
| Docker Compose / image builds | **NOT VERIFIED** — Docker CLI was present but its daemon was unavailable |
| 100-concurrent-user capacity | **NOT VERIFIED** — no representative load test or production topology selected |
| Existing Java/frontend test suites | **No project-owned Java tests or frontend test script/specs were found in the inspected locations** |

## Prioritized recommendations

### Immediate — before sharing or deploying

1. **Replace plaintext password login.** Hash passwords server-side with BCrypt or Argon2; add a server-side authentication flow with expiring sessions or signed tokens. Never return password values in API responses. Add authorization checks to user-specific endpoints. This remains a public-deployment blocker.
2. **Rotate previously exposed credentials.** Database and Google OAuth settings now use environment-variable placeholders in Spring configuration. Rotate any credentials that were previously committed, then place replacements in a secret manager or untracked local `.env`; do not commit them.
3. **Restrict data APIs.** User list/detail, chat history, tasks, achievements, points and Google data must be scoped to an authenticated user. Add authorization tests preventing cross-user reads and writes.
4. **Remediate frontend dependency advisories.** The current audit reports 6 high and 3 moderate findings. Review compatible patched versions, run the build and audit again, and do not deploy publicly while high-severity findings remain.

### High — complete the advertised AI functions

5. **Load and validate knowledge documents.** PostgreSQL full-text retrieval is implemented; define trusted source documents, index them, validate source-grounded answers and citations, and decide whether vector retrieval is needed.
6. **Verify durable, user-scoped context.** App data now uses PostgreSQL. Verify indexing, contextual retrieval, restart persistence, deletion, retention, and per-user isolation; avoid logging email contents.
7. **Validate Google integration end-to-end.** Confirm authorized redirect URIs, requested scopes, token refresh/revocation, consent, error handling and that Gmail/Calendar digest data is correctly associated with the authenticated user.

### Medium — quality and reliability

8. **Use controlled schema migrations.** Replace production `ddl-auto=update` with versioned migrations and `validate`, then test forward/rollback compatibility.
9. **Add automated coverage.** Add Spring controller/service tests and frontend interaction tests for secure login, cross-user access denial, chat, task CRUD, event CRUD, OAuth failure/success states, suggestions and recommendations. Add tests to the normal build/CI commands.
10. **Make failures explicit in the UI.** Distinguish model unavailability, missing Google connection and empty app context. Avoid returning an HTTP-success-shaped answer when the upstream operation failed.
11. **Run measured performance and recovery checks.** Use the [deployment guide](./DEPLOYMENT_GUIDE.md) for staged concurrency tests, telemetry, database backup/restore, and rollback gates. Do not claim 100-user capacity until it passes on the selected host/model.

## Reference files

- Frontend flow and API client: `frontend/src/App.jsx`, `frontend/src/services/api.js`
- Spring endpoints: `src/main/java/com/company/chatbot/controller/`
- RAG service and route implementation: `src/main/java/com/company/chatbot/service/RagApiService.java`, `rag-backend/main.py`
- Local configuration: `src/main/resources/application.properties`
- Focused RAG tests: `rag-backend/test_main.py`
- Container deployment and capacity gates: `compose.yaml`, `DEPLOYMENT_GUIDE.md`
