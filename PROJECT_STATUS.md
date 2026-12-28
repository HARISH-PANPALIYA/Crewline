# Crewline — Project Status

**Last Updated:** 2026-12-28  
**Current Status:** **Phases 0–10 Core Implementation Complete & Verified** (awaiting external credentials/rules only for live payments, production SMTP/S3, and domain TLS)  
**Active Workspace:** `D:\Crewline`  
**Selected Python:** `Python 3.12.10` (`D:\Crewline\.venv\Scripts\python.exe`)

---

## Completed Phases
- **Phase 0 (Environment & Architecture):** Inspected Windows machine, created & verified Python 3.12 `.venv`, produced `docs/ENVIRONMENT_REPORT.md`, `docs/PRD.md`, architecture docs, ADRs, DB design, ER diagram, migration policy, and roadmap.
- **Phase 1 (Infrastructure Foundation):** `pyproject.toml`, `.env.example`, local `.env` (random generated secrets, gitignored), `docker-compose.yml` (PostGIS 17 + Redis 7 + Mailpit running & healthy; optional profiles for `storage`, `scheduler`, `observability`, `full`), Alembic baseline & full initial schema migration (roundtrip tested), `/health/live`, `/health/ready`, `/health/config`, `/metrics`.
- **Phase 2 (Identity & Auth):** Argon2id hashing, email verification via SMTP/Mailpit, login with short-lived JWT access token + rotating `HttpOnly` refresh cookie + reuse family revocation + double-submit CSRF, logout/logout-all, password reset/change, session management, RBAC, `scripts/create_admin.py` CLI bootstrap.
- **Phase 3 (Catalog, Professionals, Coverage & Verification):** Categories, services, skills, pro profile, pricing models, PostGIS `service_areas` (`RADIUS` & `POLYGON`), weekly `availability_rules` & `availability_exceptions`, private document upload (magic-byte validation, SHA-256, random key) and Admin review queue.
- **Phase 4 (Discovery & Matching Engine):** Parameterized PostGIS `GEOGRAPHY` candidate filtering (`ST_DWithin`, `ST_Covers`, `ST_Distance`), `GIST` indexes, unverified exclusion, configurable normalized weights (`system_settings` cached in Redis), deterministic tie-breaking, privacy-rounded distances.
- **Phase 5 (Bookings & Concurrency):** State machine matrix, `SELECT ... FOR UPDATE` row locks, partial unique accepted-assignment index, `Idempotency-Key` replay/conflict handling, `booking_status_history`, cross-user 403 isolation.
- **Phase 6 (Notifications & Worker):** In-app notifications API, transactional `outbox_events` table, Celery worker (`apps/worker/src/celery_app.py`) with `SKIP LOCKED` outbox relay, email retry/backoff, and stale offer expiration task.
- **Phase 7 (Reviews, Disputes, Payments Boundary):** Completed-booking-only reviews, pro responses, rating recomputation, Admin moderation, disputes open/resolve, clean `PaymentProviderAdapter` boundary returning honest `503 payments_not_configured` (zero fake transactions).
- **Phase 8 (Frontend Design System & Distinct Workspaces):** Next.js 15 App Router + TypeScript + Tailwind v4 warm-editorial design system, in-memory token auth + silent cookie refresh, 26 compiled routes covering Public, Auth, Customer, Professional, and Admin experiences with honest empty states.
- **Phase 9 (Testing & QA):** Migration roundtrip passed; Pytest `10/10` passed on real PostGIS `crewline_test`; live HTTP + Mailpit verification passed; real endpoint latency benchmark recorded; Ruff clean (0 logic/import errors); Next.js `typecheck` + `build` passed.
- **Phase 10 (Production Preparation & Docs):** Non-root Dockerfiles (`api.Dockerfile`, `web.Dockerfile`), `Caddyfile`, `prometheus.yml`, `.github/workflows/ci.yml`, full security/API/testing/deployment documentation, `README.md`.

## Remaining External Requirements (Honest Blockers)
1. **Live Payments:** Requires Stripe or Razorpay selection, API/webhook secrets, and approved commission/tax/cancellation rules.
2. **Production SMTP & Object Storage:** Requires SMTP credentials and private S3/R2 bucket credentials (local dev uses Mailpit + private filesystem `./uploads/private`, or optional `--profile storage` MinIO).
3. **Production Domain & TLS:** Replace `app.example.com` in `infrastructure/configs/Caddyfile`.
4. **Browser E2E (Playwright) & Load Testing (Locust):** Deferred on local 8 GB laptop (0.61 GB free RAM at inspection); recommended in CI or higher-RAM workstation.
