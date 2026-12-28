# External Requirements & Credentials Checklist

Crewline intentionally does **not** fabricate credentials, simulate live financial transactions, or deploy paid infrastructure. Before moving from local development to live commercial operation, supply and configure the following external items:

---

## 1. Live Payments (Currently Disabled — `PAYMENTS_ENABLED=false`)

No real payments, payouts, or refunds run until these decisions and credentials are supplied:

- **Provider choice:** `stripe` or `razorpay`
- **Business rules to approve:**
  - Platform commission rate (`PAYMENT_PLATFORM_FEE_BPS`, basis points — e.g. `1000` = 10%)
  - Supported currency/currencies (`PAYMENT_CURRENCY`, ISO-4217)
  - Tax/GST/VAT calculation rules for invoices
  - Cancellation & refund window policy
  - Professional payout schedule (e.g., Stripe Connect / Razorpay Route)
- **Required credentials (keep in secret manager / env, never Git):**
  - Provider secret API key (sandbox first, then live)
  - Provider webhook signing secret
  - Publishable/public key for frontend checkout
- **Implementation step once approved:** Add a concrete subclass of `PaymentProviderAdapter` in [apps/api/src/modules/payments/provider.py](../../apps/api/src/modules/payments/provider.py), add a signature-verified webhook route (`POST /api/v1/payments/webhooks/{provider}`), test end-to-end against the provider sandbox, then set `PAYMENTS_ENABLED=true`.

---

## 2. Production Email / SMTP (Local Dev Uses Mailpit)

Local development captures all emails in Mailpit (`http://localhost:8025`). For production (Postmark, AWS SES, Resend, SendGrid, etc.):

```env
EMAIL_BACKEND=smtp
SMTP_HOST=smtp.your-provider.com
SMTP_PORT=587
SMTP_USER=<smtp_username>
SMTP_PASSWORD=<smtp_password>
SMTP_USE_TLS=true
EMAIL_FROM=no-reply@yourdomain.com
SUPPORT_EMAIL=support@yourdomain.com
```
Also configure SPF, DKIM, and DMARC DNS records for deliverability.

---

## 3. Private Object Storage — S3 / Cloudflare R2 / MinIO (Local Dev Uses Filesystem)

Professional verification documents (IDs, licenses, insurance) must live in a **private bucket with public access blocked**:

```env
STORAGE_BACKEND=s3
S3_ENDPOINT_URL=https://<account>.r2.cloudflarestorage.com   # omit for AWS S3
S3_BUCKET=crewline-private-prod
S3_ACCESS_KEY=<iam_access_key>
S3_SECRET_KEY=<iam_secret_key>
S3_REGION=us-east-1
```
Enable bucket versioning and server-side encryption at rest.

---

## 4. Production Domain, TLS & Strict Runtime Security

Replace `app.example.com` in [infrastructure/configs/Caddyfile](../../infrastructure/configs/Caddyfile) and configure:

```env
APP_ENV=production
APP_DEBUG=false
APP_PUBLIC_URL=https://app.yourdomain.com
API_PUBLIC_URL=https://app.yourdomain.com
COOKIE_SECURE=true
COOKIE_SAMESITE=lax
JWT_SECRET_KEY=<generate 48+ random bytes via secrets.token_urlsafe(48)>
CORS_ORIGINS=["https://app.yourdomain.com"]
LOG_JSON=true
```
Startup validation in `apps/api/src/core/config.py` intentionally fails fast if any insecure dev default remains when `APP_ENV=production`.

---

## 5. Production Database & Backups

- Managed or dedicated **PostgreSQL 17 with PostGIS 3.5** (not paused free-tier databases).
- Enable TLS (`sslmode=require`) in `DATABASE_URL`.
- Enable automated daily backups + WAL/PITR retention and run quarterly restore drills per [BACKUP_RECOVERY.md](BACKUP_RECOVERY.md).
- Configure Redis 7 with persistence (`appendonly yes`) for reliable Celery brokerage.

---

## 6. Deferred Local Heavy Tooling (Configured for CI)

- **Playwright E2E tests:** Written in [apps/web/tests/e2e/marketplace.spec.ts](../../apps/web/tests/e2e/marketplace.spec.ts) and wired into the `e2e` job in [.github/workflows/ci.yml](../../.github/workflows/ci.yml) (deferred locally because host RAM is `7.65 GB` with `~0.7 GB` free).
- **Locust load tests:** Written in [loadtests/locustfile.py](../../loadtests/locustfile.py); see [LOAD_TESTING.md](../testing/LOAD_TESTING.md).
