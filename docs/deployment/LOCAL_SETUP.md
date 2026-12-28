# Local Development Setup (Windows PowerShell)

Optimized for **8 GB RAM** using the hybrid workflow: `db` (PostGIS 17), `redis`, and `mailpit` run in Docker; API and Web run natively.

## 1. Prerequisites
- Python 3.12 (`py -3.12`)
- Node.js 22+ (tested on `v24.12.0` / `npm 11.6.2`)
- Docker Desktop running

## 2. Environment Variables
```powershell
Copy-Item .env.example .env
# Edit .env to set random JWT_SECRET_KEY and POSTGRES_PASSWORD
```

## 3. Start Core Infrastructure
```powershell
docker compose up -d db redis mailpit
docker compose ps
```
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

## 6. Run API Server
```powershell
python -m uvicorn apps.api.src.main:app --reload --port 8000
```
- OpenAPI docs: `http://localhost:8000/docs`
- Ready probe: `http://localhost:8000/health/ready`

## 7. Run Optional Celery Worker (for Outbox Relay / Scheduled Expiration)
```powershell
python -m celery -A apps.worker.src.celery_app:celery_app worker --loglevel=info --pool=solo
```
*(Use `--pool=solo` on Windows.)*

## 8. Frontend Setup & Run
```powershell
Set-Location apps\web
npm install
npm run dev
```
Open `http://localhost:3000`.

## 9. Optional Docker Compose Profiles
```powershell
docker compose --profile storage up -d minio
docker compose --profile observability up -d prometheus grafana
docker compose --profile full up -d
```
