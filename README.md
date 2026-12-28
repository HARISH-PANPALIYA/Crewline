# Crewline

Commercial workforce service marketplace connecting customers with verified skilled professionals through PostGIS geospatial matching, transaction-safe bookings, and auditable governance.

> **"Crewline"** is a configurable working identity (`APP_NAME` / `NEXT_PUBLIC_APP_NAME`). Zero fabricated users, bookings, reviews, or earnings exist in the database.

## Architecture
- **Backend (`apps/api`)**: Python 3.12 · FastAPI · Pydantic v2 · SQLAlchemy 2.x · psycopg v3 · Alembic · Argon2id · PyJWT · Structlog · Prometheus
- **Database**: PostgreSQL 17 + PostGIS 3.5 (`GEOGRAPHY(POINT/POLYGON, 4326)` + `GIST` indexes)
- **Async & Cache (`apps/worker`)**: Redis 7 + Celery + Transactional Outbox (`outbox_events`)
- **Frontend (`apps/web`)**: Next.js 15 App Router · TypeScript · Tailwind CSS v4 · custom warm-editorial design system with separate Customer, Professional, and Admin workspaces
- **Local Email**: Mailpit (`http://localhost:8025`)

## Quick Start (Windows PowerShell)
See [docs/deployment/LOCAL_SETUP.md](docs/deployment/LOCAL_SETUP.md) for full instructions.

```powershell
docker compose up -d db redis mailpit
.\.venv\Scripts\Activate.ps1
python -m alembic upgrade head
python -m uvicorn apps.api.src.main:app --reload --port 8000
```
In a second terminal:
```powershell
Set-Location apps\web
npm run dev
```

## Documentation Index
- [Environment Report](docs/ENVIRONMENT_REPORT.md)
- [PRD](docs/PRD.md) · [Roadmap](docs/ROADMAP.md) · [Project Status](PROJECT_STATUS.md)
- Architecture: [System Architecture](docs/architecture/SYSTEM_ARCHITECTURE.md) · [ADRs](docs/architecture/ARCHITECTURE_DECISIONS.md) · [Module Boundaries](docs/architecture/MODULE_BOUNDARIES.md) · [Data Flows](docs/architecture/DATA_FLOW.md)
- Database: [Design](docs/database/DATABASE_DESIGN.md) · [ER Diagram](docs/database/ER_DIAGRAM.md) · [Migration Policy](docs/database/MIGRATION_POLICY.md)
- API: [Conventions](docs/api/API_CONVENTIONS.md) · [Endpoint Catalog](docs/api/ENDPOINT_CATALOG.md)
- Security: [Policy](docs/security/SECURITY_POLICY.md) · [Threat Model](docs/security/THREAT_MODEL.md) · [Auth Design](docs/security/AUTHENTICATION_DESIGN.md)
- Testing: [Strategy](docs/testing/TESTING_STRATEGY.md) · [Execution & Results](docs/testing/TEST_EXECUTION.md)
- Deployment: [Local Setup](docs/deployment/LOCAL_SETUP.md) · [Production Guide](docs/deployment/DEPLOYMENT_GUIDE.md) · [Backup & Recovery](docs/deployment/BACKUP_RECOVERY.md)

## Known External Requirements (Not Simulated)
1. **Live Payments:** Provider credentials (Stripe or Razorpay), webhook secrets, and approved commission/tax/cancellation rules are required before enabling `PAYMENTS_ENABLED=true`.
2. **Production SMTP & S3:** Real SMTP relay and private S3/R2 bucket credentials are needed for production deployment.
3. **Domain & TLS:** Replace `app.example.com` in `infrastructure/configs/Caddyfile`.
