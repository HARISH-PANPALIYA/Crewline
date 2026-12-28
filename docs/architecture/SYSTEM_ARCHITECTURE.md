# Crewline — System Architecture

**Pattern:** Modular Monolith  
**Status:** Baseline Architecture (Phase 0)  
**Last Updated:** 2026-12-28

---

## 1. Architectural Overview

Crewline is structured as a **modular monolith** with strict module boundaries, single database ownership per table, and an asynchronous worker sharing the same domain packages. This delivers strong transactional integrity, low operational overhead (critical for local 8 GB RAM development and early commercial launch), and clean extraction seams if scale later justifies splitting services.

```mermaid
flowchart LR
    Browser["Web Browser"] --> Web["Next.js App Router (apps/web)"]
    Web -->|"REST /api/v1 + HttpOnly Cookie + CSRF"| API["FastAPI Modular Monolith (apps/api)"]
    API --> PG["PostgreSQL 17 + PostGIS 3.5"]
    API --> Redis["Redis 7 (Cache, Rate Limit, Broker)"]
    API -->|"Transactional Outbox"| PG
    Worker["Celery Worker (apps/worker)"] -->|"Consume Tasks"| Redis
    Worker -->|"Read/Write + Outbox Relay"| PG
    Worker --> Mail["Mailpit (dev) / SMTP (prod)"]
    API --> Storage["MinIO (dev, optional) / S3-compatible (prod)"]
```

---

## 2. Deployment & Runtime Topology

### Local Development (Hybrid — Optimized for 8 GB RAM)
- **In Docker Compose (default core profile):**
  - `db`: PostgreSQL 17 + PostGIS 3.5 (with memory limit & health check)
  - `redis`: Redis 7 Alpine (with `maxmemory` cap & health check)
  - `mailpit`: Lightweight SMTP capture + web UI for email verification/reset testing
- **Run natively on host (fast reload, low RAM):**
  - `apps/api`: Uvicorn inside `d:\Crewline\.venv` (Python 3.12.10)
  - `apps/web`: Next.js dev server via Node.js v24.12.0 / npm 11.6.2
  - `apps/worker`: Celery worker (started when testing Phase 6+ async jobs)
- **Optional Docker Compose profiles:**
  - `--profile storage`: MinIO (S3-compatible object storage for verification docs)
  - `--profile scheduler`: Celery Beat
  - `--profile observability`: Prometheus + Grafana
  - `--profile full`: Containerized `api`, `worker`, and `web` for clean-room parity tests

### Production Target (Initial Commercial Launch)
- Reverse proxy (Caddy or Nginx) terminating HTTPS with strict security headers and forwarding to stateless `api` and `web` containers.
- Managed or dedicated PostgreSQL 17 + PostGIS 3.5 with automated WAL/PITR backups.
- Redis 7 with persistence disabled for pure cache/rate-limit or AOF enabled for Celery broker reliability.
- Dedicated `worker` process (and single `beat` instance for scheduled outbox cleanup / expiration jobs).
- Private S3-compatible object storage with presigned short-lived download URLs for verification documents.

---

## 3. Repository Layout

```text
Crewline/
├── .venv/                         # Isolated Python 3.12.10 virtual environment (gitignored)
├── apps/
│   ├── api/
│   │   ├── pyproject.toml         # Backend runtime & dev dependencies (single source of truth)
│   │   ├── src/
│   │   │   ├── core/              # Config, security, logging, errors, pagination, middleware
│   │   │   ├── infrastructure/    # DB session, Redis client, storage, email, outbox, telemetry
│   │   │   ├── modules/           # 14 bounded domain modules
│   │   │   └── main.py            # FastAPI app factory, lifespan, router registration
│   │   └── tests/                 # Shared fixtures, unit, integration, API tests
│   ├── worker/
│   │   └── src/                   # Celery app, task definitions, outbox relay
│   └── web/                       # Next.js App Router + TypeScript + Tailwind CSS
├── database/
│   ├── migrations/                # Alembic environment & versioned migrations
│   └── seeds/                     # Reference catalog/settings only (NO fake users/activity)
├── infrastructure/
│   ├── docker/                    # Dockerfiles & container entrypoints
│   ├── monitoring/                # Prometheus/Grafana configs (profile-gated)
│   └── configs/                   # Reverse proxy configs
├── scripts/                       # Independent live-API test & benchmark scripts
├── docs/                          # Architecture, DB, API, security, testing, deployment docs
├── docker-compose.yml             # Resource-conscious Compose with profiles
├── .env.example                   # Documented environment variable template
├── .gitignore
├── PROJECT_STATUS.md              # Rolling execution ledger
└── README.md
```

---

## 4. Cross-Cutting Technical Decisions

| Concern | Design |
| :--- | :--- |
| **API Versioning** | All endpoints prefixed `/api/v1/`; OpenAPI schema generated cleanly with explicit response models. |
| **Error Contract** | RFC-style structured envelope: `{ "error": { "code", "message", "details", "request_id" } }`. Never expose stack traces or raw SQL errors. |
| **Configuration** | Pydantic Settings (`BaseSettings`) validating env vars at startup; fails fast in production if insecure defaults/secrets are detected. |
| **Database Layer** | SQLAlchemy 2.x typed ORM (`Mapped[...]`), explicit async or sync engine strategy (see ADR-003), connection pooling with `pool_pre_ping=True`. |
| **Identifiers** | UUID v4 (or UUID v7 when generating ordered app-side IDs) primary keys for external resources to prevent enumeration. |
| **Timestamps** | All stored as `TIMESTAMPTZ` in UTC. Client localization happens exclusively in presentation. |
| **Redis Degradation** | Cache read/write errors degrade to PostgreSQL reads with logged warnings. Rate limiter has an explicit fail-open/fail-closed policy per route (auth routes prefer conservative fallback). |
| **Observability** | `structlog` JSON logs with `X-Request-ID` correlation IDs; sensitive field scrubbing (`password`, `token`, `authorization`, `cookie`). |
| **Health Probes** | `/health/live` (process alive, no external I/O) and `/health/ready` (DB connectivity + PostGIS + optional Redis check). |
| **Idempotency** | `Idempotency-Key` header persisted in DB for booking creation and critical transitions; outbox event deduplication keys for Celery tasks. |

---

## 5. Scalability & Future Extraction Seams

Without prematurely splitting services, each module communicates only via exported service interfaces or outbox events:
- **Matching engine** can later scale onto read replicas or an isolated worker/service if geospatial search QPS dominates.
- **Notifications** already consume from Redis/outbox and can be extracted with zero booking code changes.
- **Payments** are isolated behind a provider adapter interface and append-only ledger records.
- **API tier** is stateless (session state in PostgreSQL, ephemeral cache/rate limits in Redis), enabling horizontal scaling behind a load balancer.
