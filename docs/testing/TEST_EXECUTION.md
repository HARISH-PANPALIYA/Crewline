# Test Execution Report

**Date:** 2026-12-28  
**Environment:** Windows 11 Home `10.0.26300`, Python `3.12.10` (`D:\Crewline\.venv`), Node.js `v24.12.0`, PostgreSQL `17.11` + PostGIS `3.5`, Redis `7.4-alpine`, Mailpit `v1.22`  
**Total RAM:** `7.65 GB` (`i5-1135G7`, 4C/8T)

## 1. Alembic Migration Roundtrip
- `alembic upgrade head` on `crewline`: **PASSED** (`b3cea83206b5 initial_schema`).
- `upgrade head` → `downgrade base` → `upgrade head` on `crewline_test`: **PASSED**.
- Autogenerate bug caught & fixed during inspection: `ix_users_email_lower` initially indexed `lower('email')` literal instead of `lower(email)` column; fixed before applying.

## 2. Backend Pytest Suite (`D:\Crewline\.venv\Scripts\python.exe -m pytest -v`)
- **Result:** **`10 passed, 0 failed`** in `6.09s` (against real PostGIS `crewline_test`).
- Covered:
  - `test_unit_core.py` (6 tests): Argon2id hash/verify, password strength policy, JWT roundtrip, upload magic-byte & path-traversal rejection, normalized matching score ranking, booking state machine transitions.
  - `test_auth_api.py` (3 tests): `/health/live` & `/health/ready`, register/duplicate-409/unverified-403/verify/replay-422/login cookies/CSRF-403/refresh rotation/**token reuse family revocation**, password reset revoking prior sessions, RBAC enforcement, audit log secret redaction.
  - `test_marketplace_e2e.py` (1 comprehensive integration test): catalog creation, pro onboarding (skills, services, PostGIS radius areas, weekly availability), spoofed PDF rejection, private document cross-user 403, Admin approval, PostGIS matching & unverified exclusion & empty set, booking `Idempotency-Key` replay & conflict-409, cross-user booking isolation (403), **concurrent double-accept race (`ThreadPoolExecutor` + `SELECT ... FOR UPDATE`)**, start/complete, review + reply + rating recomputation, dispute open/resolve, disabled payment boundary (`503 payments_not_configured`), real Admin overview counts.

## 3. Live API + Real Mailpit Verification (`scripts/test_live_api.py`)
- **Result:** **`ALL LIVE API CHECKS PASSED.`**
- Verified over real HTTP against running Uvicorn, PostgreSQL 17 + PostGIS 3.5, Redis 7, and Mailpit SMTP:
  - Registration → real SMTP email delivered to Mailpit → verification token extracted and verified
  - RBAC denial (`customer → /admin/overview = 403`)
  - Refresh cookie rotation with `X-CSRF-Token` double-submit
  - Payments status honestly disabled (`enabled: false`)
  - Logout immediate session revocation
- Temporary smoke test user was deleted from `crewline` dev DB afterwards (`remaining_users = 0`).

## 4. Code Quality & Frontend Production Build
- **Ruff (`apps/`, `scripts/`):** `0` logic/import/bugbear/simplify errors (with `--ignore E501`).
- **Frontend TypeScript (`npm run typecheck`):** **PASSED** (`0` errors).
- **Frontend Production Build (`npm run build`):** **PASSED** — Next.js `15.5.31`, **26/26 routes** compiled cleanly (~107–115 kB First Load JS).

## 5. Tests Not Yet Executed in This Environment
- **Playwright browser E2E tests** and **Locust load tests**: Not run yet (avoided installing heavy headless Chromium binaries given `0.61 GB` free RAM at inspection). Recommended once free RAM or CI runner is available.
- **Live payment provider webhook tests**: Blocked on provider selection & credentials (Stripe/Razorpay).
