# Deployment and Scale Readiness Guide

> **AWS Production Migration**: For the AWS EC2 (`t3.small`) + Docker Hub + GHCR + GitHub OIDC/SSM + Cloudflare Pages deployment instructions, see [AWS_DEPLOYMENT_GUIDE.md](AWS_DEPLOYMENT_GUIDE.md).

## Readiness decision

The repository now has a portable Docker Compose baseline for local development and a single-host evaluation. It is **not ready for an internet-facing production deployment** and it has **not been load-tested for 100 concurrent users**.

The blocking issue is authentication and authorization: login currently compares a password in the browser, user records can expose password data, and user-specific API operations do not consistently enforce ownership. The current Compose port is deliberately bound to `127.0.0.1` so it is not exposed to the LAN or internet by default. Keep it that way until authentication, password hashing, safe user DTOs, and ownership checks are implemented and tested across every user-data endpoint.

There is a second release blocker: `npm audit` currently reports **6 high and 3 moderate** frontend dependency advisories. Review and remediate them, rerun the production build and audit, and record the clean result before public deployment. Do not use `npm audit fix --force` as a blind release step; check the package-specific fix and compatibility first.

This guide treats “100 users” conservatively as **100 simultaneous active users**, including overlapping AI requests. If the requirement means 100 registered users with much lower concurrency, capacity requirements will differ. Neither capacity interpretation has been measured yet.

## What is in the portable stack

| Service | Purpose | Exposure and persistence |
|---|---|---|
| `frontend` | Nginx serves the Vite/React production build and proxies `/api` to Spring | Host port binds to `127.0.0.1` only |
| `api` | Spring Boot REST API | Compose-internal; health check uses `/api/chat/health` |
| `rag` | FastAPI contextual chat, suggestions, recommendations, and document search | Compose-internal; PostgreSQL-backed app data and indexed documents |
| `postgres` | Shared relational database | Compose-internal; `postgres_data` named volume |
| `ollama` | Local model inference | Compose-internal; `ollama_data` named volume |
| `model-init` | Pulls the configured Ollama model into the Ollama service on first startup | One-shot; completion gates RAG startup |

The RAG knowledge route uses PostgreSQL full-text search. It is not vector/embedding retrieval, and no document corpus is included or automatically indexed. Load approved documents before describing responses as grounded in a project knowledge base.

## Prerequisites

- Docker Desktop or Docker Engine with Compose v2; enough disk for the images and model.
- Plan model memory before startup. Ollama can consume several gigabytes of disk and RAM; CPU-only inference may be slow. The Compose defaults are a development starting point, not capacity settings.
- A Google OAuth client and deployed redirect URI only if Gmail/Calendar integration is required.
- A protected secret store for deployed credentials. Do not copy `.env` to source control or an image.

## Local startup (PowerShell)

Run commands from the repository root:

```powershell
Copy-Item .env.example .env
notepad .env
```

Replace `POSTGRES_PASSWORD` with a unique, long random value. Set the Google OAuth values only when that integration is configured; the redirect URI must exactly match the Google Cloud Console entry and the reachable application URL. Never reuse credentials that were previously committed or shared; rotate them at their issuer.

Validate Compose configuration, build, and start:

```powershell
docker compose --env-file .env -f compose.yaml config
docker compose --env-file .env -f compose.yaml up --build -d
docker compose --env-file .env -f compose.yaml ps
docker compose --env-file .env -f compose.yaml logs --tail 100 model-init rag api frontend
```

The first run downloads the selected model and may take a long time. Wait for `model-init` to exit successfully and the other services to report healthy. The local URL is `http://127.0.0.1:3000` unless `APP_PORT` is changed. The Spring health probe is available through the frontend proxy at `http://127.0.0.1:3000/api/chat/health`.

Useful operations:

```powershell
docker compose --env-file .env -f compose.yaml logs -f api rag
docker compose --env-file .env -f compose.yaml restart api rag
docker compose --env-file .env -f compose.yaml down
```

`down` preserves named volumes. Do **not** add `--volumes` unless intentionally deleting the database and model data.

## Secrets and production configuration

The Spring datasource and Google OAuth settings now use environment-variable placeholders. Compose passes the same PostgreSQL credentials to Spring and RAG; internal services use Compose DNS names rather than `localhost`. The frontend and internal APIs share the same origin through Nginx.

For a real host:

1. Put credentials in the host's secret manager (for example, AWS Secrets Manager or the provider's secret environment settings), not in a committed `.env`.
2. Set `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME`, and `SPRING_DATASOURCE_PASSWORD` for Spring, plus `POSTGRES_DB`, `POSTGRES_USER`, and `POSTGRES_PASSWORD` for PostgreSQL and RAG.
3. Set `RAG_API_BASE_URL` to the private RAG service URL, `OLLAMA_URL`/`OLLAMA_MODEL` to the selected inference service, and `GOOGLE_OAUTH_*` only when needed.
4. Configure HTTPS at a managed ingress/reverse proxy and enforce secure forwarded headers, TLS, allowed origins, request limits, and rate limits there.
5. Keep PostgreSQL, RAG, and Ollama on private networking. Do not publish their ports to the internet.
6. After introducing schema migrations, set `JPA_DDL_AUTO=validate` in production and apply migrations as a release step. The current default `update` is convenient for evaluation, not a substitute for controlled schema migrations.
7. Keep production logs at `APP_LOG_LEVEL=INFO` or stricter. Do not log prompts, credentials, OAuth tokens, or Gmail content.

The example Compose file binds only the frontend to loopback. A cloud deployment needs the provider's HTTPS ingress to route to the frontend service; do not make the API or database public as a shortcut.

## Data backup and recovery

Back up PostgreSQL off-host, encrypt backups, restrict access, and periodically test restoration. Named volumes protect against container recreation, not host loss, deletion, ransomware, or bad migrations.

One-off local backup using PostgreSQL's custom archive format:

```powershell
docker compose --env-file .env -f compose.yaml exec -T postgres sh -c 'pg_dump -Fc -U "$POSTGRES_USER" -d "$POSTGRES_DB" -f /tmp/employee-chatbot.dump'
docker compose --env-file .env -f compose.yaml cp postgres:/tmp/employee-chatbot.dump .\employee-chatbot.dump
docker compose --env-file .env -f compose.yaml exec -T postgres rm -f /tmp/employee-chatbot.dump
```

Restore only into a deliberate target database after taking a fresh backup:

```powershell
docker compose --env-file .env -f compose.yaml cp .\employee-chatbot.dump postgres:/tmp/employee-chatbot.dump
docker compose --env-file .env -f compose.yaml exec -T postgres sh -c 'pg_restore --clean --if-exists -U "$POSTGRES_USER" -d "$POSTGRES_DB" /tmp/employee-chatbot.dump'
docker compose --env-file .env -f compose.yaml exec -T postgres rm -f /tmp/employee-chatbot.dump
```

For production, use the managed database's automated backups and point-in-time recovery where available; define and test explicit RPO/RTO targets before launch. The Ollama model volume can be repopulated by pulling the configured model again. Document content and app data live in PostgreSQL and must be included in its backups.

## 100-user capacity plan and release gates

Do not infer capacity from connection-pool or thread counts. AI generation is synchronous, latency and throughput depend on model, prompt size, CPU/GPU, and Ollama parallelism, and the slowest tier limits the complete request path.

Before calling the service ready for 100 concurrent users:

1. Select the actual host, database tier, model provider/model, CPU/GPU profile, memory, and region. Record versions and resource limits.
2. Add the authentication/ownership protections above and security tests first. The current app must not be used for a public load test with real user data.
3. Run functional tests and database migration/restore tests against the same deployment topology.
4. Instrument request rate, latency percentiles, HTTP error rate, JVM heap/GC, CPU/memory, Hikari active/pending/timeouts, PostgreSQL connections/locks/slow queries, RAG pool wait time, Ollama queue depth, inference duration, and model errors.
5. Load test in stages (for example 1, 5, 10, 25, 50, then 100 concurrent virtual users), separating ordinary API traffic from chat traffic. Include realistic request bodies and token limits; do not issue a sudden 100-client test against a shared or production model.
6. Agree on service-level objectives before the test. A suggested initial gate for non-AI endpoints is p95 below 500 ms and under 1% server errors at target concurrency. Set a separate AI response-time objective based on actual user expectations; record p50/p95/p99 and queue time. Require no database pool exhaustion, sustained memory growth, dropped data, or cross-user data leakage.
7. Hold the 100-user load for at least 30 minutes, then run a longer soak and a restart/failure recovery test. Repeat after changing model, instance size, pool sizes, or deployment region.
8. Increase capacity only from measured bottlenecks. Scale stateless Spring and RAG replicas behind private service discovery/load balancing; size PostgreSQL for aggregate connections (`replicas x pool maximum`, plus migrations/monitoring); use managed inference or separately scaled GPU inference for sustained AI traffic. Verify request timeouts and retry semantics before enabling retries that might duplicate writes.
9. Keep a rollback image/tag, schema compatibility plan, automated backups, and a tested restore/rollback procedure for every release.

`OLLAMA_NUM_PARALLEL=2`, the RAG pool maximum of 20, and the Spring pool maximum of 15 are conservative example defaults. They do not imply two, 20, or 100 users can be served at a particular latency. Raising them without measuring can increase memory use, database pressure, and inference queueing.

## Choosing a host

| Option | Suitable use | Important constraints |
|---|---|---|
| Vercel | Static frontend hosting | Not a host for this entire Compose stack or local Ollama. The frontend would need a public HTTPS API hosted elsewhere, with correct same-origin/proxy/CORS configuration. |
| Render or Railway | Containerized evaluation or a small deployment | Confirm current persistent-volume, private-network, sleep/availability, resource, GPU/model, and billing behavior for the selected plan. Use paid always-on compute and managed persistent PostgreSQL for production; do not assume a free tier can meet concurrency or availability targets. |
| AWS | Production architecture with explicit control | A typical direction is CloudFront/ALB ingress, ECS/Fargate for stateless API/RAG services, RDS PostgreSQL, Secrets Manager, CloudWatch, and a managed inference endpoint. Self-hosting Ollama may require GPU infrastructure and separate capacity planning. Configure private subnets, security groups, TLS, backups, alarms, and deployment rollback. |

Provider specifics, pricing, free-tier rules, and model availability change; verify them against the provider account and current service documentation before committing to a design. The Compose setup is a portability baseline, not a one-click production blueprint.

## Verification status and known blockers

- RAG focused Python tests: **7 passed** in the preceding implementation check.
- Frontend Vite production build: **passed** in the preceding check.
- Java build: **not verified**; Maven and a Maven wrapper were unavailable in the environment. The container image build is also unverified.
- Compose execution/image builds: **not verified**; Docker CLI was present, but `docker info` reported the daemon unavailable. `docker compose config` can still be checked without a daemon.
- No 100-user load test, full browser journey suite, end-to-end Google OAuth test, production restore drill, or authenticated multi-user isolation test has been completed.
- Frontend dependency audit: **FAIL** — 6 high and 3 moderate advisories reported for current dependencies (including Axios, React Router, PostCSS, and Vite). This must be resolved and re-audited before a public release.
- The running RAG process may still be using an older code version; restart it through its owner/deployment mechanism to load current source changes.
- Public deployment remains **blocked** until secure server-side authentication and resource ownership authorization are implemented and tested.
