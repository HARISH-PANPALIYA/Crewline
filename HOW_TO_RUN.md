# How to Run Crewline (Windows PowerShell)

Complete guide to running the **Crewline** workforce service marketplace locally with **Supabase** (PostgreSQL + PostGIS + Auth), **FastAPI**, and **Next.js**.

---

## 1. Prerequisites

- **Python 3.12.x** installed inside the project virtual environment at `D:\Crewline\.venv\Scripts\python.exe`
  > Always use `D:\Crewline\.venv\Scripts\python.exe` — never bare `python` or global `pip` (Windows may have Python 3.13/3.14 as the system default).
- **Node.js 20+** and `npm`
- **Supabase project** with PostgreSQL + PostGIS enabled

> **Currency:** Everything defaults to **Indian Rupee (`INR` / `₹`)** via `PAYMENT_CURRENCY=INR` and `NEXT_PUBLIC_DEFAULT_CURRENCY=INR`.

---

## 2. Environment Files

Ensure both local env files exist (both are `.gitignore`d and must **never** be committed):

1. **`D:\Crewline\.env`** (backend) — copy from `.env.example` and configure:
   - `AUTH_PROVIDER=supabase`
   - `DATABASE_URL=postgresql+psycopg://...` (your Supabase Postgres URL)
   - `SUPABASE_URL=https://<your-project>.supabase.co`
   - `SUPABASE_PUBLISHABLE_KEY=...`
   - `SUPABASE_SECRET_KEY=...`
   - `REDIS_ENABLED=false` (optional for local dev without Docker)
   - `EMAIL_BACKEND=disabled` (no custom domain/SMTP needed)
   - `PAYMENT_CURRENCY=INR`
   - `PAYMENTS_ENABLED=false` (live payments disabled until gateway credentials are added)
   - `APP_PUBLIC_URL=http://localhost:3001`
   - `CORS_ORIGINS=["http://localhost:3001","http://127.0.0.1:3001","http://localhost:3000","http://127.0.0.1:3000"]`

2. **`D:\Crewline\apps\web\.env.local`** (frontend):
   ```env
   NEXT_PUBLIC_API_URL=http://127.0.0.1:8000/api/v1
   NEXT_PUBLIC_DEFAULT_CURRENCY=INR
   NEXT_PUBLIC_SUPABASE_URL=https://<your-project>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<your-publishable-key>
   ```

---

## 3. One-Time Database Setup (Fresh Database Only)

Run migrations and seed the predefined blue-collar trade catalog (10 domains, 42 tasks, 32 skills — **zero** fake users or bookings):

```powershell
Set-Location D:\Crewline

# Apply Alembic migrations
.\.venv\Scripts\python.exe -m alembic upgrade head

# Seed predefined blue-collar domains, sub-tasks, and skills (idempotent)
.\.venv\Scripts\python.exe database/seeds/seed_blue_collar_catalog.py
```

---

## 4. Start the Application (2 Terminals)

### Terminal 1 — Backend API (FastAPI on port `8000`)

```powershell
Set-Location D:\Crewline
.\.venv\Scripts\python.exe -m uvicorn apps.api.src.main:app --host 127.0.0.1 --port 8000
```

Verify API health:
- Open `http://127.0.0.1:8000/health/ready` → should show `"status":"ok"` with PostgreSQL & PostGIS info.
- OpenAPI docs: `http://127.0.0.1:8000/docs`

### Terminal 2 — Frontend Web (Next.js on port `3001`)

> Port **`3001`** is used because Windows may run `grafana.exe` on port `3000`.

```powershell
Set-Location D:\Crewline\apps\web

# First time or after code changes:
npm install
npm run build

# Start production build locally:
npx next start --port 3001
```

*(For active frontend development with hot reload, you can use `npm run dev -- --port 3001` instead of `build` + `start`.)*

---

## 5. Key App URLs

| Experience | URL |
|---|---|
| Home / Landing | `http://localhost:3001` |
| Discover & Match Workers | `http://localhost:3001/discover` |
| Sign In | `http://localhost:3001/login` |
| Register (Customer) | `http://localhost:3001/register` |
| Register (Worker / Professional) | `http://localhost:3001/register?role=professional` |
| Customer Dashboard | `http://localhost:3001/customer` |
| Worker Dashboard | `http://localhost:3001/professional` |
| Worker Profile, Domains & Sub-tasks | `http://localhost:3001/professional/profile` |
| Worker Verification Uploads | `http://localhost:3001/professional/verification` |
| Worker Coverage Area (Optional) | `http://localhost:3001/professional/coverage` |
| Admin Analytics & Operations | `http://localhost:3001/admin` |
| Admin Verification Queue | `http://localhost:3001/admin/verifications` |

---

## 6. Authentication Setup (Supabase + Google Sign-In)

1. In **Supabase Dashboard → Authentication → URL Configuration**:
   - **Site URL:** `http://localhost:3001`
   - **Redirect URLs:** add `http://localhost:3001/**`
2. **Google Sign-In (free, no domain needed):**
   - In Google Cloud Console → *Google Auth Platform* → create OAuth Client ID (*Web application*)
   - Authorized JavaScript origin: `http://localhost:3001`
   - Authorized redirect URI: `https://<your-project>.supabase.co/auth/v1/callback`
   - While in *Testing* mode, add test Gmail addresses under **Audience → Test users**
   - Paste **Client ID** and **Client Secret** into **Supabase → Authentication → Providers → Google** and save
3. **Email + password without a custom domain (optional):**
   - In **Supabase → Authentication → Sign In / Providers → Email**, keep **Enable email provider** **ON** and toggle **Confirm email** **OFF**

### Granting Admin Access

No one can self-register as `admin`. After deciding the admin email, grant the role in **Supabase SQL Editor**:

```sql
INSERT INTO user_roles (user_id, role_id)
SELECT u.id, r.id
FROM users u
CROSS JOIN roles r
WHERE lower(u.email) = 'your-admin@example.com'
  AND r.code = 'admin'
ON CONFLICT DO NOTHING;
```

Then sign in at `http://localhost:3001/login` with that email — you are automatically redirected to `/admin`.

---

## 7. How Matching Works

- **Workers** pick a **Broad Trade Domain** (e.g. *Electrical*, *AC & HVAC*, *Plumbing*), add the **sub-tasks** they can repair (plus optional **specific repair keywords** in Notes), set their **₹ rate**, and pin their **Base Area** on the map.
  - If a worker has **not** created explicit polygon/radius rows in `/professional/coverage`, Crewline automatically matches against their saved **Base Area** pin within the customer's search radius.
  - If a worker **has** added explicit service areas in `/professional/coverage`, Crewline strictly honors those boundaries.
- **Customers** on `/discover` choose a **Broad Domain**, then either select a **pre-written sub-task** or type a **custom query** (e.g. *"air cooler noisy"*, *"MCB tripping"*), share their location or drop a pin on OpenStreetMap, set a **radius (km)**, and click **Find Workers**.

---

## 8. Running Checks & Tests

```powershell
Set-Location D:\Crewline

# Backend lint
.\.venv\Scripts\python.exe -m ruff check apps/api/src --ignore E501

# Backend automated tests (uses isolated TEST_DATABASE_URL, never Supabase prod)
.\.venv\Scripts\python.exe -m pytest apps/api/tests

# Frontend typecheck & build
Set-Location D:\Crewline\apps\web
npm run typecheck
npm run build
```

---

## 9. Troubleshooting

- **`EADDRINUSE` on port `3000`:** Leave Windows system services alone; run Crewline frontend on `--port 3001`.
- **Google OAuth "Access blocked":** Add the Gmail account under *Google Cloud Console → Google Auth Platform → Audience → Test users*.
- **No workers showing in `/discover`:** Ensure the worker has:
  1. **Accepting new booking requests** checked on `/professional/profile`
  2. At least one **sub-task** added in the matching trade domain
  3. A **Base Area pin** saved on `/professional/profile` (or an active area on `/professional/coverage`)
  4. Customer's search radius covers that location (and if the worker is still unverified, leave **Show verified workers only** unchecked)
- **Worker saved profile but sees old values:** Check for the green **Saved** badge next to the **Save Profile** button or the bottom-right toast; confirm `/health/ready` returns `200`.
