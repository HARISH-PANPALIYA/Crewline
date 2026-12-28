# Architecture Decision Records (ADRs)

Each major technical decision follows the **Context → Decision → Alternatives → Consequences** format.

---

## ADR-001: Modular Monolith Architecture

- **Status:** Accepted
- **Context:** Crewline is a commercial marketplace with interconnected workflows (identity, profiles, geospatial discovery, bookings, reviews, payments, admin). Team size is small and local hardware is constrained (~8 GB RAM).
- **Decision:** Build a single FastAPI modular monolith with 14 strictly bounded domain modules under `apps/api/src/modules/`, backed by a single PostgreSQL 17 + PostGIS 3.5 database, plus a Celery worker consuming from Redis.
- **Alternatives:**
  - *Microservices:* Rejected — massive operational overhead, distributed transaction complexity, and unsustainable memory footprint locally.
  - *Unstructured layered monolith:* Rejected — quickly devolves into circular imports and tangled SQL queries.
- **Consequences:** Strong ACID transactions across booking/status/outbox flows; fast debugging; simple deployment. Requires strict enforcement of module interface boundaries (no cross-module private repository imports).

---

## ADR-002: Python 3.12.10 Isolated Virtual Environment

- **Status:** Accepted
- **Context:** The development machine has Python 3.14.2 as default `python` and Python 3.12.10 installed separately. Ecosystem stability for FastAPI, SQLAlchemy, psycopg, Celery, and Pillow/cryptography is strongest on Python 3.12.
- **Decision:** Pin backend development to Python 3.12.10 using `py -3.12 -m venv .venv` at `d:\Crewline\.venv` and `apps/api/pyproject.toml` specifying `requires-python = ">=3.12,<3.13"`.
- **Alternatives:**
  - *Python 3.14.2:* Rejected — newer release risks binary wheel gaps and dependency incompatibilities.
  - *Global pip installs:* Rejected — pollutes system interpreters and breaks reproducibility.
- **Consequences:** All Python commands and CI pipelines must target 3.12 explicitly. No global Python installation is modified.

---

## ADR-003: SQLAlchemy 2.x with Sync Engine (psycopg v3) for Core Domain + Selective Async

- **Status:** Proposed (confirm before Phase 1 coding)
- **Context:** Part 4.1 notes: *"Use asynchronous APIs where beneficial, but do not force async everywhere."* Crewline uses both FastAPI and Celery workers. Celery tasks run synchronously; sharing SQLAlchemy ORM models, repositories, and services cleanly across API and worker avoids duplicating data-access code.
- **Decision:** Use SQLAlchemy 2.x with **psycopg v3 (`postgresql+psycopg://`)** synchronous pooled sessions for repositories and Celery workers (executed inside FastAPI's threadpool for sync route handlers or scoped dependency sessions), reserving `async def` for I/O-bound HTTP clients or streaming endpoints where it adds clear value.
- **Alternatives:**
  - *Full async SQLAlchemy (`asyncpg`):* Higher concurrency ceiling for massive I/O-bound APIs, but forces either duplicated sync DB code for Celery or nested event-loop bridges (`asyncio.run`) in workers, increasing bug surface.
- **Consequences:** Clean, single repository layer shared between `apps/api` and `apps/worker`; simpler Alembic migrations; straightforward Pytest transactions and rollbacks. Can migrate read-heavy search endpoints to async later if load testing proves threadpool saturation.

---

## ADR-004: PostgreSQL 17 + PostGIS 3.5 as Primary Source of Truth

- **Status:** Accepted
- **Context:** Crewline requires strict relational integrity (bookings, ledger, RBAC, audit logs) and true geospatial queries (radius search, distance calculation, service area containment).
- **Decision:** Standardize on PostgreSQL 17 with PostGIS 3.5 extension using `GEOGRAPHY(POINT, 4326)` and `GEOGRAPHY(POLYGON, 4326)` with `GIST` indexes. No mandatory cloud vendor lock-in (works with any standard `DATABASE_URL`).
- **Alternatives:**
  - *Supabase managed dependency:* Rejected — vendor coupling and free-tier pausing violate requirements.
  - *Haversine math in Python:* Rejected — does not scale and cannot leverage spatial indexes.
  - *Dedicated Elasticsearch cluster:* Rejected — excessive RAM/ops cost for initial scale.
- **Consequences:** Accurate ellipsoidal distance calculations in meters via `ST_DWithin` / `ST_Distance` and atomic relational + spatial transactions.

---

## ADR-005: Hybrid Local Development with Docker Compose Profiles

- **Status:** Accepted
- **Context:** Machine has 7.65 GB RAM total with ~0.6–1.0 GB free during active work; Docker Desktop WSL2 VM is capped at 3.65 GiB.
- **Decision:** Run `db` (PostGIS), `redis`, and `mailpit` in Docker Compose by default with explicit memory limits. Run `api` (`.venv`), `worker` (when needed), and `web` (Node 24) natively on Windows during daily development. Put `minio`, `beat`, `prometheus`, `grafana`, and containerized `api`/`web` behind Compose profiles.
- **Alternatives:**
  - *Everything in Docker Compose simultaneously:* Rejected — risks OOM thrashing and sluggish developer experience on 8 GB RAM.
- **Consequences:** Fast iteration and low RAM usage while keeping infrastructure reproducible. Full containerized parity stays available via `--profile full`.

---

## ADR-006: Authentication — Argon2id + Short-Lived JWT Access + Rotating HttpOnly Refresh Cookie + CSRF

- **Status:** Accepted
- **Context:** Browser clients must stay protected against XSS token theft and CSRF attacks while supporting immediate revocation and session management.
- **Decision:**
  - Hash passwords with **Argon2id** (`argon2-cffi`).
  - Access token: short-lived signed JWT (15 min default) kept in memory on the frontend (never `localStorage`).
  - Refresh token: cryptographically random opaque token, stored **SHA-256 hashed** in `refresh_tokens`, delivered in an `HttpOnly; SameSite=Lax; Path=/api/v1/auth` cookie (`Secure` in production).
  - Rotation on every refresh with family tracking: reuse of a rotated token revokes the entire session family.
  - CSRF protection: Double-submit token header (`X-CSRF-Token`) required for cookie-authenticated state-changing auth routes (and Origin/Referer validation).
- **Alternatives:**
  - *Tokens in `localStorage`:* Rejected — vulnerable to XSS extraction.
  - *Stateless long-lived JWTs:* Rejected — impossible to revoke immediately on logout or suspension.
- **Consequences:** Strong browser security posture, instant session revocation, auditable active sessions.

---

## ADR-007: Transactional Outbox for Asynchronous Workflows

- **Status:** Accepted
- **Context:** Publishing directly to Redis/Celery inside a database transaction can emit events for rolled-back transactions or lose events if Redis is briefly unreachable after commit.
- **Decision:** Persist domain events (`outbox_events`) inside the same PostgreSQL transaction as business mutations (registration verification, booking transitions, dispute creation). A lightweight relay task/process publishes pending events to Celery and marks them dispatched with idempotent consumer keys.
- **Alternatives:**
  - *Direct `task.delay()` in request handlers:* Rejected — risks silent lost notifications or phantom emails on rollback.
- **Consequences:** Reliable at-least-once delivery for critical notifications and side effects without introducing Kafka.

---

## ADR-008: Next.js App Router + TypeScript + Custom Design System

- **Status:** Accepted
- **Context:** Crewline requires three distinct, high-craft role experiences (Customer, Professional, Admin) with strong accessibility, zero fabricated data, and zero generic template styling.
- **Decision:** Use Next.js (App Router), TypeScript, Tailwind CSS with CSS custom property design tokens (warm off-white canvas, charcoal ink, muted olive/forest accent, restrained earthy secondary tones), React Hook Form, Zod, and a custom accessible component library under `apps/web/src/design-system/`.
- **Alternatives:**
  - *Pre-built heavy admin UI templates:* Rejected — clashes with editorial visual direction and creates generic SaaS aesthetics.
- **Consequences:** Cohesive, brand-configurable UI tailored to Crewline's operational needs.
