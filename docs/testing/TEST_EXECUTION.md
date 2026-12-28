# Test Execution Report

**Date:** 2026-12-28 (Post-Hardening Release Validation)  
**Environment:** Windows 11 Home `10.0.26300`, Python `3.12.10` (`D:\Crewline\.venv`), `fastapi 0.169.1`, `starlette 1.11.2`, `pytest 9.2.0`, Node.js `v24.12.0`, Next.js `15.5.31`, PostgreSQL `17.11` + PostGIS `3.5`, Redis `7.4-alpine`, Mailpit `v1.22`  
**Host RAM:** `7.65 GB` total, `0.79 GB` free at inspection

## 1. Dependency Security & Tree Check
- `pip check`: **`No broken requirements found.`**
- `pip-audit`: **`No known vulnerabilities found`** (resolved all **14** prior advisories by upgrading `fastapi 0.116.2 → 0.169.1`, `starlette 0.48.0 → 1.11.2`, `pytest 8.4.2 → 9.2.0`; zero suppressions). Local editable package `crewline-api` skipped because it is not on PyPI.

## 2. Backend Tests (`pytest -v` — isolated `crewline_test` DB + temp storage)
- **Result:** **`15 passed, 0 failed`** in `15.98s` (`STRAY UPLOADS: 0`).
- Suites:
  - `test_unit_core.py` (6): Argon2id, password policy, JWT, magic-byte upload validation, matching score math, booking state machine.
  - `test_auth_api.py` (3): health probes, register/verify/replay/refresh rotation/**reuse family revocation**/CSRF-403, password reset & RBAC, secret scrubbing in audit logs.
  - `test_marketplace_e2e.py` (1): full catalog → pro onboarding → document RBAC → PostGIS matching & empty set → `Idempotency-Key` replay/conflict → **concurrent double-accept (`SELECT ... FOR UPDATE`)** → review/reply → dispute/resolve → disabled payment boundary (`503`).
  - `test_worker_and_edge_cases.py` (1): `POLYGON` `ST_Covers` matching, `availability_exceptions`, Celery `relay_outbox_events` & `expire_stale_offers`, admin suspension session revocation.
  - `test_security_and_reliability.py` (4): sibling-prefix path traversal blocked (`is_relative_to`), Redis unavailability graceful degradation, production config fail-fast validator, cross-origin refresh `403` & admin self-suspend `409`.

## 3. Migrations & PostGIS Query Plan
- `alembic current`: `b3cea83206b5 (head)` · `alembic check`: **`No new upgrade operations detected.`**
- 4 `GIST` spatial indexes verified (`bookings`, `professional_profiles`, `service_areas.center_point`, `service_areas.boundary`).
- `EXPLAIN (ANALYZE, BUFFERS)` confirmed **`Index Scan using ix_service_areas_center_gist`** (`Execution Time: 3.090 ms`, `shared hit=25`).

## 4. Lint, CI YAML & Frontend Build
- **Ruff (`apps/`, `scripts/`, `loadtests/`):** `0` errors (`--ignore E501`).
- **CI Workflow (`.github/workflows/ci.yml`):** YAML valid (`jobs: ['backend', 'frontend', 'e2e']`). **Remote execution not run** because `D:\Crewline` has no `git remote` yet.
- **Next.js `typecheck` & `build`:** **PASSED** (`0` TS errors, **31/31 routes** compiled cleanly).

## 5. Previously Executed Live Checks (Unchanged Runtime Behavior)
- `scripts/create_admin.py` verified idempotent; `scripts/test_full_workflows.py` **PASSED** against live Uvicorn + Mailpit + PostGIS + Redis; documented startup verified HTTP `200` on API & Web routes; dev DB remains clean (`users = 0`, structural `roles` + `matching_weights` intact).

## 6. Skipped / Deferred Locally
- **Playwright E2E (`apps/web/tests/e2e/marketplace.spec.ts`):** Configured for CI `e2e` job; skipped locally due to `0.79 GB` free RAM.
- **Locust load test (`loadtests/locustfile.py`):** Configured and documented; skipped locally due to `0.79 GB` free RAM.
