# Crewline — Environment Report

**Inspection Date:** 2026-12-28 (11:23 IST)  
**Active Project Directory:** `D:\Crewline`  
**Overall Readiness:** **Ready with Hardware Constraints** (all required core tools are installed and working; Python 3.12.10 virtual environment is created and verified; memory budget requires lightweight hybrid local development).

> Note: An earlier environment report exists at repository root ([ENVIRONMENT_REPORT.md](../ENVIRONMENT_REPORT.md)) from when the workspace was located at `F:\Crewline`. It has been preserved untouched; this file is the canonical report under `docs/ENVIRONMENT_REPORT.md` for `D:\Crewline`.

---

## 1. Operating System & Hardware

| Component | Measured Value |
| :--- | :--- |
| **OS** | Microsoft Windows 11 Home Single Language `10.0.26300` (64-bit) |
| **CPU** | 11th Gen Intel(R) Core(TM) i5-1135G7 @ 2.40 GHz (`4` cores / `8` logical processors) |
| **RAM** | `7.65 GB` total, **`0.61 GB` free** at inspection time |
| **Drive `C:`** | `84.13 GB` free / `252.10 GB` total |
| **Drive `D:` (project)** | `46.48 GB` free / `60.18 GB` total |
| **PowerShell Execution Policy** | `CurrentUser: RemoteSigned`, `LocalMachine: Restricted` (allows `Activate.ps1` and `npm.ps1`) |

### Hardware Constraint Assessment
- Free RAM (`0.61 GB` at inspection) is **very tight** because Docker Desktop's WSL2 backend is running alongside the OS and IDE.
- **Mitigation:** Run only essential infrastructure containers (`db`, `redis`, `mailpit`) in Docker Compose with explicit memory limits, and run `apps/api` (`.venv`), `apps/worker` (when needed), and `apps/web` natively on Windows during daily coding. Keep `minio`, `beat`, `prometheus`, and `grafana` behind Docker Compose profiles.

---

## 2. Python Installations & Virtual Environment

No global Python installations were modified, uninstalled, or upgraded. Global `PATH` was not changed.

| Version | Executable Path | Notes |
| :--- | :--- | :--- |
| **Python 3.12.10** | `C:\Users\panpa\AppData\Local\Programs\Python\Python312\python.exe` | **Selected backend interpreter.** `pip 25.0.1` and `venv` available. |
| **Python 3.14.2** | `C:\Users\panpa\AppData\Local\Programs\Python\Python314\python.exe` | System default for bare `python` and `py`. **Do NOT use for Crewline.** |
| Windows Store alias | `C:\Users\panpa\AppData\Local\Microsoft\WindowsApps\python.exe` | Stub alias (and `python3` resolves to `WindowsApps\python3.exe`). |

- **Additional Python Tooling Detected:** `uv.exe` at `C:\Users\panpa\AppData\Local\Programs\Python\Python314\Scripts\uv.exe` (not used to alter global state; `poetry` not installed).
- **`pip` PATH Order:** `where.exe pip` lists Python 3.14's `pip.exe` first, Python 3.12's second. **Never run bare `pip install` outside an activated venv** — always use `.\.venv\Scripts\python.exe -m pip ...`.

### Verified Project Virtual Environment

| Check | Result |
| :--- | :--- |
| **Location** | `D:\Crewline\.venv` |
| **Creation Command** | `py -3.12 -m venv D:\Crewline\.venv` |
| **Python Version** | `Python 3.12.10` |
| **`sys.executable`** | `D:\Crewline\.venv\Scripts\python.exe` |
| **`python -m pip --version`** | `pip 25.0.1 from D:\Crewline\.venv\Lib\site-packages\pip (python 3.12)` |
| **`.gitignore`** | `.venv/` added |

---

## 3. Node.js, npm, and Git

| Tool | Version | Path | Status |
| :--- | :--- | :--- | :--- |
| **Node.js** | `v24.12.0` | `C:\Program Files\nodejs\node.exe` | Installed and working (compatible with modern Next.js; verify selected Next.js engine range in Phase 1) |
| **npm** | `11.6.2` | `C:\Program Files\nodejs\npm.cmd` | Installed and working (selected JS package manager) |
| **Git** | `2.52.0.windows.1` | `C:\Program Files\Git\cmd\git.exe` | Installed and working |

`pnpm` and `yarn` are not installed; use `npm` consistently across the repository.

---

## 4. Docker & Docker Compose

| Property | Measured Value |
| :--- | :--- |
| **CLI Path** | `C:\Users\panpa\AppData\Local\Programs\DockerDesktop\resources\bin\docker.exe` |
| **Client / Server Engine** | `Docker version 29.8.1` (build `4a63305`) |
| **Docker Compose** | `v5.5.1` |
| **Context / Kernel** | `desktop-linux`, WSL2 `6.18.33.2-microsoft-standard-WSL2` |
| **VM Resources** | `8` CPUs, `3.65 GiB` RAM limit |
| **Availability** | **Running and operational** |
| **Existing Containers** | `1` internal/hidden running container reported by `docker info` (`docker ps` shows `0` user containers) |
| **Existing Images (untouched)** | `alpine:latest` (13 MB), `iris-ml:latest` (2.13 GB), `docker/welcome-to-docker:latest` (22.2 MB) |

No existing Docker containers, images, or volumes were modified or deleted.

---

## 5. Missing Dependencies & Compatibility Issues

- **Missing system tools:** None required (`psql` and `redis-cli` are not installed natively on Windows, which is expected — use `docker compose exec db psql ...` and `docker compose exec redis redis-cli ...`).
- **Missing project dependencies:** None installed yet inside `.venv` or `apps/web` (scheduled for Phase 1 after architecture review).
- **Compatibility warnings:**
  1. **Default `python` / `py` is `3.14.2`:** Always activate `.\.venv\Scripts\Activate.ps1` or invoke `.\.venv\Scripts\python.exe` explicitly. Never invoke bare `python3`.
  2. **Very low free RAM (`0.61 GB`):** Docker Desktop's WSL2 VM allows up to `3.65 GiB`. Avoid starting optional Compose services (`minio`, `prometheus`, `grafana`) simultaneously with browser/IDE/Next.js dev server unless needed. Consider capping WSL2 RAM in `%UserProfile%\.wslconfig` manually if memory pressure interferes (do not modify automatically).
  3. **Node.js `v24.12.0`:** Very recent major release — pin a Next.js version and libraries with explicit Node 24 compatibility and verify `npm install` + `npm run build` in Phase 1.
  4. **Workspace path mismatch in older root report:** Root `ENVIRONMENT_REPORT.md` references `F:\Crewline`; current active workspace is `D:\Crewline` (which resolves the disk space constraint: 46.48 GB free vs 5.89 GB free).

---

## 6. Exact Setup Commands (PowerShell)

```powershell
# Navigate to workspace
Set-Location D:\Crewline

# Create virtual environment (already completed)
py -3.12 -m venv .venv

# Activate virtual environment in PowerShell
.\.venv\Scripts\Activate.ps1

# Verify interpreter & pip ownership
python --version
python -c "import sys; print(sys.executable)"
python -m pip --version

# Install dependencies (once pyproject.toml is created in Phase 1)
python -m pip install -e "apps/api[dev]"
```

If running in a new shell without activating first:

```powershell
D:\Crewline\.venv\Scripts\python.exe -m pip --version
```
