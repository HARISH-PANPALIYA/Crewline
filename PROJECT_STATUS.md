# Crewline — Project Status

**Last Updated:** 2026-12-28  
**Current Status:** **Complete Locally — Verified End-to-End** (Git initialized, initial commit created, all local tasks & bug fixes verified; external credentials documented honestly)  
**Active Workspace:** `D:\Crewline`  
**Selected Python:** `Python 3.12.10` (`D:\Crewline\.venv\Scripts\python.exe`)

---

## Completed Milestones
- **Git Repository Initialized:** `git init -b main` in `D:\Crewline`, verified `.gitignore` blocks `.env`, `.venv/`, `uploads/`, `node_modules/`, and `.next/`.
- **Full-App Audit & Fixes Completed:**
  - Fixed critical RBAC sidebar bug where Professionals linked to `/customer/notifications` (added shared `NotificationsPanel`, `AccountSettingsPanel`, `/professional/notifications`, `/professional/reviews`, `/professional/settings`).
  - Added missing UI pages: `/customer/disputes`, `/admin/bookings` (linked from Admin Overview), Availability Exceptions UI on `/professional/coverage`, `?service=` pre-selection on `/professionals/[id]`, and `Resend verification email` button on `/login` for unverified accounts.
  - Fixed silent Celery worker bug in `expire_stale_offers()` (`db.flush()` before querying open assignments under `autoflush=False`).
  - Fixed pytest leaking uploaded PDFs into `D:\Crewline\uploads\` by isolating `LOCAL_STORAGE_PATH` to a temp directory cleaned at session end; removed previous stray PDFs.
- **Verification Completed (Actual Runs):**
  - `alembic current` → `b3cea83206b5 (head)` · `alembic check` → `No new upgrade operations detected.`
  - `pytest -v` → **`11 passed, 0 failed`** (`7.06s`, `STRAY UPLOADS COUNT: 0`).
  - `scripts/create_admin.py` → verified creation + idempotency.
  - `scripts/test_full_workflows.py` → **PASSED** full live Admin → Mailpit → Pro Verify → PostGIS Match → Booking → Complete → Review/Reply → Dispute/Resolve workflow.
  - Dev DB verified spotless: `roles = ['customer', 'professional', 'admin']`, `system_settings = ['matching_weights']`, `users = 0`.
  - `ruff check apps scripts loadtests --ignore E501` → **All checks passed!**
  - Next.js `npm run typecheck` + `npm run build` → **PASSED** (**31/31 routes** compiled cleanly).
  - Documented startup commands verified returning **HTTP `200`** on all tested API and web endpoints.
- **CI, Playwright & Locust Configured:**
  - Playwright E2E spec at `apps/web/tests/e2e/marketplace.spec.ts` + `e2e` job in `.github/workflows/ci.yml` (deferred locally due to `0.70 GB` free RAM).
  - Locust load tests at `loadtests/locustfile.py` + `docs/testing/LOAD_TESTING.md`.

## Known Security Findings (`pip-audit`)
- `starlette 0.48.0` (pulled by `fastapi<0.117`) and `pytest 8.4.2` (dev-only) reported 14 advisories; upgrade FastAPI/Starlette (`>=1.3.1`) and pytest (`>=9.0.3`) in a controlled dependency upgrade PR.

## Remaining External Requirements (See `docs/deployment/EXTERNAL_REQUIREMENTS.md`)
1. **Live Payments:** Provider selection (`stripe` or `razorpay`), API/webhook secrets, and commission/tax/cancellation rules (`PAYMENTS_ENABLED=false`).
2. **Production SMTP:** Real SMTP relay credentials & SPF/DKIM/DMARC DNS.
3. **Private S3/R2 Storage:** Bucket credentials with public access blocked.
4. **Domain & TLS:** Replace `app.example.com` in `infrastructure/configs/Caddyfile` and set production env vars.
