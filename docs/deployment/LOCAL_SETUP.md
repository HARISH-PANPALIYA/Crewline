# Local Development Setup (Windows PowerShell)

Optimized for **8 GB RAM** using the hybrid workflow: `db` (PostGIS 17), `redis`, and `mailpit` run in Docker; API and Web run natively.

## 1. Prerequisites
- Python 3.12 (`py -3.12`; verified with `fastapi 0.169.1`, `starlette 1.11.2`, `pytest 9.2.0`)
- Node.js 22+ (verified on `v24.12.0` / `npm 11.6.2`)
- Docker Desktop running
- Git (`2.52+`)

## 2. Environment Variables
```powershell
Copy-Item .env.example .env
# Edit .env to set random JWT_SECRET_KEY and POSTGRES_PASSWORD
```
`.env` is gitignored — never commit secrets.

## 3. Start Core Infrastructure
```powershell
docker compose up -d db redis mailpit
docker compose ps
```
Verified healthy services: `crewline-db` (`PostgreSQL 17.11` + `PostGIS 3.5`), `crewline-redis` (`Redis 7.4-alpine`), `crewline-mailpit` (`Mailpit v1.22`).  
Mailpit web UI: `http://localhost:8025`

## 4. Backend Setup (Python 3.12 `.venv`)
```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -e ".[dev]"
python -m alembic upgrade head
```

## 5. Create Initial Administrator (No Hardcoded Defaults)
```powershell
$env:ADMIN_EMAIL="admin@yourdomain.com"
$env:ADMIN_PASSWORD="ChangeThisStrongPass!123"
$env:ADMIN_NAME="Platform Admin"
python scripts/create_admin.py
```
Verified idempotent (re-running attaches the `admin` role safely without duplicating users).

## 6. Run API Server (Terminal 1)
```powershell
python -m uvicorn apps.api.src.main:app --reload --port 8000
```
Verified HTTP `200` on `/health/live`, `/health/ready`, `/health/config`, `/api/v1/services/categories`.  
OpenAPI docs: `http://localhost:8000/docs`

## 7. Run Optional Celery Worker (for Outbox Relay / Offer Expiration)
```powershell
python -m celery -A apps.worker.src.celery_app:celery_app worker --loglevel=info --pool=solo
```
*(Use `--pool=solo` on Windows.)*

## 8. Frontend Setup & Run (Terminal 2)
```powershell
Set-Location apps\web
npm install
npm run dev
```
For production build check:
```powershell
npm run typecheck
npm run build
npm run start -- --port 3000
```
Verified **31/31 routes** built cleanly with zero TypeScript errors and HTTP `200` on `/`, `/discover`, `/services`, `/login`, `/register`.

## 9. Running Tests
```powershell
# Backend unit + integration + API + worker + security tests (isolated crewline_test DB + temp upload dir)
D:\Crewline\.venv\Scripts\python.exe -m pytest -v

# Dependency vulnerability scan (0 known vulnerabilities after FastAPI/Starlette/pytest upgrades)
D:\Crewline\.venv\Scripts\python.exe -m pip_audit

# Live API + Mailpit smoke check (requires API running on :8000)
D:\Crewline\.venv\Scripts\python.exe scripts/test_live_api.py

# Locust load test (see docs/testing/LOAD_TESTING.md)
```
Playwright E2E tests live in `apps/web/tests/e2e/marketplace.spec.ts` and run in CI (`.github/workflows/ci.yml`). See [EXTERNAL_REQUIREMENTS.md](EXTERNAL_REQUIREMENTS.md) for live payments, SMTP, S3, and domain TLS requirements.
