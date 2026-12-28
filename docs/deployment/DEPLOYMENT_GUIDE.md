# Production Deployment Guide

> **Status:** Not yet deployed to production. Follow all checklist items below before routing real user traffic.

## 1. Pre-Deployment Checklist
- [ ] Managed/dedicated **PostgreSQL 17 with PostGIS 3.5** (`sslmode=require`, daily automated backups + WAL/PITR).
- [ ] **Redis 7** with `appendonly yes` enabled for Celery task durability.
- [ ] Private **S3 / Cloudflare R2** bucket (block public access, enable encryption & versioning).
- [ ] Real **SMTP relay** credentials + verified SPF/DKIM/DMARC records.
- [ ] Secret manager (Vault / cloud KMS) supplying `JWT_SECRET_KEY` (48+ random bytes), DB/Redis/SMTP/S3 secrets.
- [ ] Domain + HTTPS configured in [infrastructure/configs/Caddyfile](../../infrastructure/configs/Caddyfile) (replace `app.example.com`).
- [ ] Reverse proxy / WAF rate limiting configured in front of API auth routes.
- [ ] GitHub remote configured and full `.github/workflows/ci.yml` (`backend`, `frontend`, `e2e`) passing green.
- [ ] Container & npm security scan (`trivy`, `npm audit`) executed.
- [ ] (Optional, when approved) Payment provider adapter implemented & sandbox webhook verified before setting `PAYMENTS_ENABLED=true`.

## 2. Production Environment Variables (Minimum Required)
```env
APP_ENV=production
APP_DEBUG=false
APP_PUBLIC_URL=https://app.yourdomain.com
API_PUBLIC_URL=https://app.yourdomain.com
COOKIE_SECURE=true
COOKIE_SAMESITE=lax
JWT_SECRET_KEY=<48+ random bytes>
CORS_ORIGINS=["https://app.yourdomain.com"]
DATABASE_URL=postgresql+psycopg://...
REDIS_URL=redis://...
CELERY_BROKER_URL=redis://...
CELERY_RESULT_BACKEND=redis://...
EMAIL_BACKEND=smtp
SMTP_HOST=...
SMTP_PORT=587
SMTP_USER=...
SMTP_PASSWORD=...
SMTP_USE_TLS=true
STORAGE_BACKEND=s3
S3_BUCKET=...
S3_ACCESS_KEY=...
S3_SECRET_KEY=...
LOG_JSON=true
```
`apps/api/src/core/config.py` fails fast at startup if any unsafe development default remains when `APP_ENV=production`.

## 3. Release Sequence
1. Build images from [api.Dockerfile](../../infrastructure/docker/api.Dockerfile) and [web.Dockerfile](../../infrastructure/docker/web.Dockerfile) (non-root users).
2. Run database migrations: `python -m alembic upgrade head`.
3. Bootstrap the first administrator once via `scripts/create_admin.py` using ephemeral env vars, then clear them.
4. Start `api`, `worker`, `beat` (single instance), `web`, and reverse proxy.
5. Verify `/health/live`, `/health/ready`, and Prometheus `/metrics` scraping (`infrastructure/monitoring/prometheus.yml`).
6. Confirm backup/restore drill passes per [BACKUP_RECOVERY.md](BACKUP_RECOVERY.md).
