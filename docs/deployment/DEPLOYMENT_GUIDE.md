# Production Deployment Guide

1. **Provision infrastructure:** Managed/dedicated PostgreSQL 17 with PostGIS 3.5, Redis 7 (AOF enabled for Celery broker), private S3-compatible object storage bucket (public access blocked), SMTP provider, and compute host for containers.
2. **Configure environment:** Set `APP_ENV=production`, `APP_DEBUG=false`, `COOKIE_SECURE=true`, cryptographically random `JWT_SECRET_KEY` (48+ bytes), exact HTTPS `CORS_ORIGINS`, `STORAGE_BACKEND=s3`, real `SMTP_*` credentials. Startup fails fast if unsafe defaults remain.
3. **Run migrations:** `python -m alembic upgrade head` before routing traffic.
4. **Bootstrap initial admin:** Run `scripts/create_admin.py` once using ephemeral secret env vars, then clear them.
5. **Deploy containers:** Build `infrastructure/docker/api.Dockerfile` and `infrastructure/docker/web.Dockerfile`, run behind `infrastructure/configs/Caddyfile` (or Nginx) for TLS termination and security headers.
6. **Observability:** Scrape `/metrics` internally via Prometheus (`infrastructure/monitoring/prometheus.yml`), collect structured JSON logs (`LOG_JSON=true`), monitor `/health/ready` and `crewline_outbox_events_dispatched_total`.
7. **Payments Activation (Future):** Implement concrete Stripe/Razorpay adapter in `apps/api/src/modules/payments/provider.py`, verify sandbox webhooks end-to-end, confirm platform commission/tax rules, then enable `PAYMENTS_ENABLED=true`.
