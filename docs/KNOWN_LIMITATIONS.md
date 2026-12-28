# Known Limitations & Release Blockers

This list documents every remaining gap honestly. **Do not claim full production readiness until the external items below are configured and verified.**

---

## 1. External Infrastructure & Business Blockers (Not Simulated)
1. **Live Payments Disabled (`PAYMENTS_ENABLED=false`):** No payment provider (Stripe or Razorpay) credentials, webhook signing secrets, commission rates, tax rules, or refund policies have been supplied. `/api/v1/payments/intents` returns `503 payments_not_configured`.
2. **No Remote GitHub Repository:** `D:\Crewline` is initialized locally with no `git remote`, so GitHub Actions (`.github/workflows/ci.yml`, including the Playwright `e2e` job) has **not** executed remotely on GitHub yet. YAML syntax and the backend/frontend steps were validated locally.
3. **Production SMTP Not Configured:** Local dev captures email in Mailpit (`http://localhost:8025`). Real SMTP relay credentials and SPF/DKIM/DMARC DNS records are required for production email delivery.
4. **Private S3/R2 Storage Not Configured:** Local dev uses `./uploads/private`. Production requires a private S3-compatible bucket with public access blocked, encryption, and versioning.
5. **Domain & TLS Not Provisioned:** `infrastructure/configs/Caddyfile` still contains the placeholder `app.example.com`.

## 2. Environment-Deferred Tests
- **Playwright Browser E2E:** Spec written at [apps/web/tests/e2e/marketplace.spec.ts](../../apps/web/tests/e2e/marketplace.spec.ts) and wired into CI, but **not executed locally** because the host had only `~0.79 GB` free RAM (`7.65 GB` total).
- **Locust Load Test:** Configured at [loadtests/locustfile.py](../../loadtests/locustfile.py) ([LOAD_TESTING.md](testing/LOAD_TESTING.md)), but **not executed locally** to avoid thrashing the 8 GB Windows laptop. Sequential baseline latency was recorded with `scripts/benchmark_api.py`.

## 3. Dependency / Tooling Notes
- **Local editable package `crewline-api`:** Skipped by `pip-audit` because it is not hosted on PyPI (expected).
- **Zero known advisories in both ecosystems:** `pip-audit` (`0` vulnerabilities) and `npm audit` (`0` vulnerabilities after upgrading to `next@16.5.3` and `zod@4.6.7`).
- **Remote Trivy container scan pending GitHub push:** Configured in `.github/workflows/ci.yml` (`container-security` job).
- **Frontend ESLint config:** `apps/web/package.json` defines `"lint": "next lint"`, while ESLint config packages were kept minimal to save disk/RAM; TypeScript strict checking (`npm run typecheck`) and production compilation (`npm run build`) are enforced.
- **Line-length style (`E501`):** Ruff is verified clean with `--ignore E501`; full auto-formatting is optional.
