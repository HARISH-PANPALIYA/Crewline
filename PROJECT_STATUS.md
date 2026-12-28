# Crewline — Project Status

**Last Updated:** 2026-12-28  
**Current Status:** **Hardened & Locally Validated — NOT Yet Production-Deployed** (awaiting external infrastructure, credentials, GitHub remote, and payment provider decisions)  
**Active Workspace:** `D:\Crewline`  
**Selected Python:** `Python 3.12.10` (`D:\Crewline\.venv\Scripts\python.exe`)

---

## Completed Milestones
- **Security Advisory Remediation:** Upgraded `fastapi 0.116.2 → 0.169.1`, `starlette 0.48.0 → 1.11.2`, and `pytest 8.4.2 → 9.2.0`. `pip check` clean; **`pip-audit`: `No known vulnerabilities found`** (all 14 prior advisories resolved, zero suppressions).
- **Application Security Hardening:**
  - Fixed sibling-directory path traversal check in `LocalPrivateStorageBackend._resolve_safe()` (`Path.is_relative_to()`).
  - Re-sanitized `Content-Disposition` download filename header.
  - Added `Origin` allowlist check on `POST /api/v1/auth/refresh`.
  - Prevented Admin self-suspension (`409 Conflict`).
  - Added `IntegrityError` replay handling for concurrent duplicate `Idempotency-Key` booking requests.
- **Database, Performance & Reliability:**
  - `alembic current` → `b3cea83206b5 (head)` · `alembic check` → `No new upgrade operations detected.`
  - Verified all 4 PostGIS `GIST` indexes and `EXPLAIN (ANALYZE, BUFFERS)` **`Index Scan using ix_service_areas_center_gist`** (`Execution Time: 3.090 ms`).
  - Verified graceful Redis degradation & Celery outbox relay / stale offer expiration (`db.flush()` fix).
- **Test & Build Results (Actual Runs):**
  - `pytest -v`: **`15 passed, 0 failed`** (`15.98s`, `STRAY UPLOADS: 0`, isolated `crewline_test` DB).
  - `ruff check apps scripts loadtests --ignore E501`: **0 errors**.
  - `.github/workflows/ci.yml`: YAML valid (`['backend', 'frontend', 'e2e']`).
  - Next.js `typecheck` & `build`: **PASSED** (**31/31 routes**).
  - Live Mailpit + Admin bootstrap + full Customer/Pro/Admin workflow verified previously; dev DB spotless (`users = 0`, `roles` & `matching_weights` intact).

## Honest Release Blockers & Deferred Items
See [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md), [docs/security/SECURITY_AUDIT.md](docs/security/SECURITY_AUDIT.md), and [docs/deployment/EXTERNAL_REQUIREMENTS.md](docs/deployment/EXTERNAL_REQUIREMENTS.md):
1. **No GitHub Remote:** Push to a GitHub repository to execute `.github/workflows/ci.yml` remotely (including the Playwright `e2e` job).
2. **Playwright & Locust Deferred Locally:** Host RAM `0.79 GB` free / `7.65 GB` total.
3. **Live Payments Disabled (`PAYMENTS_ENABLED=false`):** Requires Stripe/Razorpay selection, credentials, and approved commission/tax/refund rules.
4. **Production Infra Pending:** Managed PostGIS + backups, persistent Redis, real SMTP relay + DNS, private S3/R2 bucket, domain TLS, WAF/CDN.
