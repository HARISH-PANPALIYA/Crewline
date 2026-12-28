# Crewline — Project Status

**Last Updated:** 2026-12-28  
**Current Status:** **Hardened, Audited & Ready for GitHub Push** (0 known `pip-audit` and `npm audit` vulnerabilities; NOT yet production-deployed)  
**Active Workspace:** `D:\Crewline`  
**Selected Python:** `Python 3.12.10` (`D:\Crewline\.venv\Scripts\python.exe`)

---

## Completed Milestones
- **Zero Known Dependency Vulnerabilities:**
  - Backend: `fastapi 0.169.1`, `starlette 1.11.2`, `pytest 9.2.0` → **`pip-audit`: `No known vulnerabilities found`** (`pip check` clean).
  - Frontend: `next 16.5.3` (Turbopack), `zod 4.6.7` → **`npm audit`: `found 0 vulnerabilities`**.
- **Security Hardening & Quality Verification:**
  - `Path.is_relative_to()` traversal guard, re-sanitized `Content-Disposition`, `Origin` allowlist on `/auth/refresh`, admin self-suspend `409`, `IntegrityError` idempotency replay, `db.flush()` fix in `expire_stale_offers()`.
  - `mypy` clean on `apps/api/src/core` + `bookings/policies.py` (fixed `structlog` `MutableMapping` annotations).
  - `ruff check apps scripts loadtests --ignore E501`: **All checks passed!**
  - `docker compose config --quiet`: **valid**.
  - `pytest -v`: **`15 passed, 0 failed`** (`crewline_test` DB, `STRAY UPLOADS: 0`).
  - `alembic check`: **`No new upgrade operations detected.`** · PostGIS `GIST` index `Index Scan` verified (`3.090 ms`).
  - Next.js `16.5.3` `typecheck` + `build`: **PASSED** (`0` TS errors, all routes compiled cleanly).
- **CI/CD & Load Testing Upgraded:**
  - [.github/workflows/ci.yml](.github/workflows/ci.yml): 4 reproducible jobs — `backend` (`pip check`, Alembic roundtrip, Ruff, `pip-audit`, `pytest`), `frontend` (`npm ci`, `npm audit --audit-level=high`, `typecheck`, `build`), `container-security` (Trivy image scans on both Dockerfiles), and `e2e` (ephemeral PostGIS + Redis + Mailpit + `create_admin.py` + pinned `@playwright/test@1.51.1` full marketplace journey).
  - [loadtests/locustfile.py](loadtests/locustfile.py): host safety guard (refuses non-local hosts unless explicitly allowed) + weighted realistic browse/matching/auth-read workload.
  - See [docs/testing/CI_PIPELINE.md](docs/testing/CI_PIPELINE.md) for exact GitHub remote publishing commands.

## Honest External Blockers (No Fake Credentials / No Remote Yet)
1. **GitHub Remote Not Configured:** Provide your empty repo URL (`https://github.com/<owner>/<repo>.git`) and push `main` to execute all 4 CI jobs remotely (including Trivy and Playwright E2E).
2. **Playwright & Locust Deferred Locally:** Host RAM `0.68 GB` free / `7.65 GB` total.
3. **Live Payments Disabled (`PAYMENTS_ENABLED=false`):** Requires Stripe/Razorpay choice, credentials, and approved commission/tax/refund rules.
4. **Production Infra Pending:** Managed PostGIS + backups, persistent Redis, real SMTP relay + DNS, private S3/R2 bucket, domain TLS, WAF/CDN.
