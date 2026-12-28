# Test Execution Report

**Date:** 2026-12-28  
**Environment:** Windows 11 Home `10.0.26300`, Python `3.12.10` (`D:\Crewline\.venv`), Node.js `v24.12.0`, PostgreSQL `17.11` + PostGIS `3.5`, Redis `7.4-alpine`, Mailpit `v1.22`  
**Host RAM:** `7.65 GB` total, `0.70 GB` free at inspection

## 1. Alembic Migrations & Drift Check
- `alembic current`: `b3cea83206b5 (head)`.
- `alembic check`: **`No new upgrade operations detected.`** (zero model/schema drift).
- Roundtrip on `crewline_test`: `upgrade head` → `downgrade base` → `upgrade head` **PASSED**.
- Structural reference data verified in dev `crewline`: `roles = ['customer', 'professional', 'admin']`, `system_settings = ['matching_weights']`, `users = 0`.

## 2. Backend Pytest Suite (`D:\Crewline\.venv\Scripts\python.exe -m pytest -v`)
- **Result:** **`11 passed, 0 failed`** in `7.06s` (isolated `crewline_test` DB + isolated temp upload dir; `STRAY UPLOADS COUNT: 0`).
- Real bug caught & fixed by `test_worker_and_edge_cases.py`: `expire_stale_offers()` lacked `db.flush()` before querying remaining `OFFERED` assignments under `autoflush=False`, which prevented stale bookings from transitioning to `EXPIRED`. Fixed in [celery_app.py](../../apps/worker/src/celery_app.py).

## 3. Admin Bootstrap & Full Live Marketplace Workflow
- `scripts/create_admin.py` created the initial Admin account cleanly and behaved idempotently on second execution.
- `scripts/test_full_workflows.py` **PASSED** end-to-end against live Uvicorn + PostgreSQL 17/PostGIS 3.5 + Redis 7 + Mailpit:
  - Admin catalog setup → Customer & Pro registration → real Mailpit email verification → Pro profile/skills/services/PostGIS radius/schedule → spoofed PDF rejected (`422`) → valid PDF uploaded → private doc download denied to customer (`403`), allowed to admin (`200`) → Admin approves → PostGIS matching returns verified pro → Booking created → Pro accepts/starts/completes → Review & pro reply → Dispute opened & resolved → RBAC (`403`) & disabled payments (`503`) confirmed.
- Dev DB cleaned afterwards (`users = 0`, default `matching_weights` restored, stray uploads deleted).

## 4. Security Audit (`pip-audit`)
- Ran `D:\Crewline\.venv\Scripts\python.exe -m pip_audit`:
  - **Reported 14 advisories across 2 packages:**
    - `starlette 0.48.0` (pulled transitively by `fastapi 0.116.2` pin `<0.49`): upgrade to newer FastAPI + Starlette `>=1.3.1` in a planned dependency bump once compatibility is verified.
    - `pytest 8.4.2` (dev-only): advisory `PYSEC-2026-1845`, fixed in `9.0.3`.
- Git secret protection verified: `.env`, `.venv/`, `uploads/`, `apps/web/node_modules`, and `apps/web/.next` are all ignored via `.gitignore`.

## 5. Frontend Checks & Documented Startup Verification
- `npm run typecheck`: **PASSED** (`0` errors; `playwright.config.ts` and `tests/` excluded from Next.js `tsconfig.json`).
- `npm run build`: **PASSED** — Next.js `15.5.31`, **31/31 routes** compiled cleanly (~107–115 kB First Load JS).
- Documented server startup verified live: HTTP `200` on `/health/live`, `/health/ready`, `/health/config`, `/api/v1/services/categories`, `/`, `/discover`, `/services`, `/login`, `/register`.
- **Ruff (`apps/`, `scripts/`, `loadtests/`):** `All checks passed!` (`--ignore E501`).

## 6. Deferred Local Heavy Tooling
- **Playwright browser E2E:** Deferred locally because host had only `0.70 GB` free RAM (`7.65 GB` total). Spec written at [apps/web/tests/e2e/marketplace.spec.ts](../../apps/web/tests/e2e/marketplace.spec.ts) and wired into the `e2e` job in [.github/workflows/ci.yml](../../.github/workflows/ci.yml).
- **Locust load tests:** Configured at [loadtests/locustfile.py](../../loadtests/locustfile.py); instructions in [LOAD_TESTING.md](LOAD_TESTING.md).
