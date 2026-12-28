# Environment Report

**Inspection Date:** December 28, 2026  
**Project Folder:** `F:\Crewline`  
**Overall Readiness:** **Conditionally Ready** (all core tools are installed and working, with two important resource/version precautions noted below)

---

## 1. Project Directory

- **Path:** `F:\Crewline`
- **Location:** Local Windows NTFS drive (`F:`, labeled `New Volume`)
- **Current Status:** Empty (`0` files or folders found before creating this report)
- **Existing Files Modified/Deleted:** None
- **Drive Space on `F:`:** `5.89 GB` free out of `11.84 GB` total (`5.95 GB` used)

---

## 2. Python

Both Python 3.14 and Python 3.12 are installed via the Windows Python launcher (`py`). **No Python versions were uninstalled and global `PATH` was not changed.**

| Version | Executable Path | Status |
| :--- | :--- | :--- |
| **Python 3.12.10** | `C:\Users\panpa\AppData\Local\Programs\Python\Python312\python.exe` | Installed (preferred for this project). `pip 25.0.1` and `venv` are available. |
| **Python 3.14.2** | `C:\Users\panpa\AppData\Local\Programs\Python\Python314\python.exe` | Installed (currently the default for `python` and `py`). |
| Windows Store alias | `C:\Users\panpa\AppData\Local\Microsoft\WindowsApps\python.exe` | Stub alias (not used first because Python 3.14 appears earlier on `PATH`). |

- **Python Launcher:** `C:\Windows\py.exe`
- **Command to use for this project:** Always run `py -3.12` (for example, `py -3.12 -m venv .venv`) so the project uses Python 3.12.10 instead of 3.14.2.
- **`python3` warning:** `where python3` resolves to the Microsoft Store alias (`WindowsApps\python3.exe`), so avoid running bare `python3`.

---

## 3. Docker Desktop

- **Status:** **Installed and running**
- **CLI Path:** `C:\Users\panpa\AppData\Local\Programs\DockerDesktop\resources\bin\docker.exe`
- **Docker Engine Version:** `29.8.1` (both client and server)
- **Docker Compose Version:** `v5.5.1` (`docker compose`)
- **Context / Backend:** `desktop-linux` running on WSL2 (Linux kernel `6.18.33.2-microsoft-standard-WSL2`)
- **Docker Resources Seen:** `8` CPUs, `3.65 GiB` memory limit configured inside Docker Desktop
- **Existing State (untouched):** `1` running container reported by `docker info` (not shown in standard `docker ps`) and `3` images. Nothing was stopped, reset, or deleted.
- **Note:** At the time of inspection, a **Docker Desktop Updater** process (`Docker Desktop Updater-240920`) was running in the background. Let it finish naturally and avoid force-closing it.

---

## 4. Node.js, npm, and Git

| Tool | Version | Path | Status |
| :--- | :--- | :--- | :--- |
| **Node.js** | `v24.12.0` | `C:\Program Files\nodejs\node.exe` | Installed and working |
| **npm** | `11.6.2` | `C:\Program Files\nodejs\npm.ps1` | Installed and working |
| **Git** | `2.52.0.windows.1` | `C:\Program Files\Git\cmd\git.exe` | Installed and working |

- **PowerShell Execution Policy:** `CurrentUser` is set to `RemoteSigned`, which allows `npm.ps1` to run normally in PowerShell.

---

## 5. System Resources

- **Operating System:** Microsoft Windows 11 Home Single Language (`10.0.26300`)
- **CPU:** 11th Gen Intel Core i5-1135G7 @ 2.40 GHz (`4` cores / `8` logical processors)
- **Total RAM:** `7.65 GB`
- **Free RAM (at inspection):** `0.98 GB`
  - *Top active users at the time:* Memory Compression (~467 MB), Chrome (~312 MB), Windows Defender (~262 MB), Antigravity / `agy` (~724 MB combined), `courgette64` (~239 MB, likely tied to the background Docker updater), and `vmmemWSL` (~227 MB for Docker/WSL2).

### Local Drives

| Drive | Volume Name | Total Size | Free Space | File System |
| :--- | :--- | ---: | ---: | :--- |
| `C:` | `Windows` | `252.10 GB` | `84.14 GB` | NTFS |
| `D:` | `new volume` | `60.18 GB` | `46.48 GB` | NTFS |
| `F:` | `New Volume` | `11.84 GB` | **`5.89 GB`** | NTFS |

---

## 6. Missing Dependencies

No required system-level tools are missing for starting development. All core tools (`Python 3.12`, `Docker Desktop` with `Compose`, `Node.js`, `npm`, and `Git`) are already installed.

Project-level dependencies (Python virtual environment, backend packages, frontend `node_modules`, and database container) have **not** been installed yet — those will be set up inside the project folder during the next phase after your approval.

*(Optional later checks: a database GUI client such as DBeaver/pgAdmin if you prefer visual browsing, and a code formatter/linter setup inside the project — neither is required right now.)*

---

## 7. Potential Compatibility & Resource Issues

1. **Default Python is `3.14.2`, not `3.12.10` (Important)**  
   Running plain `python` uses Python 3.14. Some Python libraries used in web APIs, databases, and background jobs lag behind on brand-new Python releases.  
   *Fix:* Explicitly create the project virtual environment using `py -3.12 -m venv .venv` and always activate it before installing packages. No global changes needed.

2. **Limited Free Space on Drive `F:` (`5.89 GB` free)**  
   Drive `F:` is only `11.84 GB` total. A modern full-stack project (backend virtual environment + frontend `node_modules` + build caches + local logs/uploads) can easily consume `1–3+ GB`, leaving very little breathing room.  
   *Recommendation:* Consider moving the project to `D:\Crewline` (which has `46.48 GB` free) before installing heavy dependencies, **or** free up space on `F:`.

3. **Tight RAM (`7.65 GB` total, ~`1 GB` free right now)**  
   Running Docker containers alongside an IDE, browser, backend server, and frontend dev server on an 8 GB laptop can cause slowdowns or high disk swapping. Docker Desktop alone is currently allowed to take up to `3.65 GiB`.  
   *Recommendation:* Keep local development lightweight (see below).

4. **Docker Desktop Background Update**  
   A Docker Desktop updater process was active during inspection. Avoid restarting or running heavy Docker commands until the update completes.

5. **Node.js `v24.12.0` Compatibility**  
   Node 24 is very modern and works with current major frontend frameworks. We will choose well-maintained, up-to-date packages that explicitly support Node 24 (and verify during setup) so there are no surprises.

---

## 8. Recommended Development Setup & Next Steps

To run comfortably on your laptop without wasting RAM or disk space:

- **Hybrid local workflow (recommended for 8 GB RAM):**
  - Run **PostgreSQL** (and **Redis** only once we add caching/background jobs) inside **Docker Compose** using lightweight Alpine images.
  - Run the **Python 3.12 backend** natively inside a local `.venv` virtual environment (faster startup, lower RAM usage, easy debugging).
  - Run the **Node.js frontend** natively with `npm` (fast hot-reload, lower RAM usage than Dockerizing Node).
- **Avoid running everything in Docker during daily coding** so your laptop stays responsive.
- **Close unused browser tabs** while running Docker + dev servers, and optionally cap Docker/WSL2 memory later (e.g., to `2 GB`) if the laptop feels sluggish.
- **Decide on project location** (`F:\Crewline` vs. `D:\Crewline`) before we install packages.

### Proposed Next Phase (awaiting your approval)

1. Confirm whether you want to keep the project in `F:\Crewline` or move it to `D:\Crewline`.
2. Initialize Git repository (`.gitignore` configured to ignore `.venv`, `node_modules`, `.env`, and secrets).
3. Agree on the core **architecture & tech stack** for the service marketplace (e.g., roles: Customer, Professional, Admin; backend framework, frontend framework, database, authentication approach, and local dev structure).
4. Set up the **empty project skeleton** (Python 3.12 `.venv`, minimal Docker Compose for PostgreSQL, health-check API endpoint, and minimal frontend shell) — with **no fake data** and **no paid services**.
