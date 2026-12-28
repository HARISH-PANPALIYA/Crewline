# CI/CD Pipeline & GitHub Publishing

## 1. Workflow Jobs ([.github/workflows/ci.yml](../../.github/workflows/ci.yml))

| Job | Purpose | Isolation & Security |
| :--- | :--- | :--- |
| **`backend`** | Python 3.12 install, `pip check`, Alembic roundtrip (`upgrade head` → `downgrade base` → `upgrade head` → `alembic check`), Ruff, **`pip-audit`**, `pytest -v` | Dedicated ephemeral `postgis/postgis:17-3.5-alpine` (`crewline_test`) + `redis:7.4-alpine` service containers |
| **`frontend`** | Node 22 `npm ci`, **`npm audit --audit-level=high`**, `npm run typecheck`, `npm run build` | Reproducible lockfile install |
| **`container-security`** | Builds `api.Dockerfile` & `web.Dockerfile` and scans both with **Trivy (`aquasecurity/trivy-action@0.30.0`)** failing on fixable `HIGH,CRITICAL` CVEs | Non-root container builds |
| **`e2e`** | Ephemeral `crewline_e2e` PostGIS + Redis + Mailpit; bootstraps CI admin via `scripts/create_admin.py`; starts live API + Next.js production server; runs pinned `@playwright/test@1.51.1` covering full catalog, pro onboarding + PDF verification + approval, PostGIS discovery, booking, accept/start/complete, and admin RBAC denial | Uploads Playwright HTML report artifact on failure |

## 2. Publishing to GitHub (Manual User Step)

`D:\Crewline` currently has **no GitHub remote configured** (only local branch `main`). No URL was invented and nothing was pushed.

1. Create an **empty** private or public repository on GitHub (do not initialize with README/license/.gitignore).
2. Copy its repository URL, e.g. `https://github.com/<your-username-or-org>/<repo-name>.git` (or SSH `git@github.com:<owner>/<repo>.git`).
3. Run:
   ```powershell
   Set-Location D:\Crewline
   git remote add origin https://github.com/<your-username-or-org>/<repo-name>.git
   git push -u origin main
   ```
4. Open the **Actions** tab on GitHub to watch all 4 CI jobs (`backend`, `frontend`, `container-security`, `e2e`) execute automatically.
