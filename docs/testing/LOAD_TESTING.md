# Load Testing Guide (Locust)

Load testing uses [loadtests/locustfile.py](../../loadtests/locustfile.py) against an **isolated staging or local test instance** — never production without explicit approval.

## Install Locust (Optional — kept out of default `.venv` to save disk/RAM)
```powershell
D:\Crewline\.venv\Scripts\python.exe -m pip install locust
```

## Run Headless Baseline Test
```powershell
# Start API first on port 8000, then run 20 virtual users for 60 seconds
D:\Crewline\.venv\Scripts\python.exe -m locust -f loadtests/locustfile.py `
  --host http://127.0.0.1:8000 `
  --headless -u 20 -r 5 -t 60s `
  --csv docs/testing/locust_results
```

## Run Interactive Web UI
```powershell
D:\Crewline\.venv\Scripts\python.exe -m locust -f loadtests/locustfile.py --host http://127.0.0.1:8000
```
Open `http://localhost:8089`.

## Target Metrics to Record
- Requests per second (RPS)
- p50 / p95 / p99 latency per endpoint (especially `/api/v1/matching/search` with PostGIS GIST index)
- Error rate (%)
- PostgreSQL connection utilization (`SELECT count(*) FROM pg_stat_activity;`)
- Host RAM and CPU headroom
