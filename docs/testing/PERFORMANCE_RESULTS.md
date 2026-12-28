# Performance Benchmark Results

**Measured Date:** 2026-12-28  
**Machine:** Windows 11 Home `10.0.26300`, Intel i5-1135G7 (4C/8T), `7.65 GB` RAM  
**Stack:** Native Uvicorn (`Python 3.12.10`, single worker) → Docker PostgreSQL `17.11` / PostGIS `3.5` + Redis `7.4-alpine`  
**Script:** [scripts/benchmark_api.py](../../scripts/benchmark_api.py) (`50` sequential requests per endpoint, empty dev catalog/users tables)

| Endpoint | Requests | Errors | p50 | p95 | p99 |
| :--- | ---: | ---: | ---: | ---: | ---: |
| `GET /health/live` | 50 | 0 | `4.85 ms` | `6.91 ms` | `7.14 ms` |
| `GET /health/ready` | 50 | 0 | `16.24 ms` | `17.99 ms` | `18.47 ms` |
| `GET /api/v1/services/categories` | 50 | 0 | `14.18 ms` | `17.57 ms` | `20.91 ms` |
| `GET /api/v1/services` | 50 | 0 | `12.20 ms` | `14.77 ms` | `15.28 ms` |
| `GET /api/v1/professionals` | 50 | 0 | `15.33 ms` | `19.24 ms` | `20.42 ms` |

*Note: These reflect cold/baseline single-worker sequential latency on an empty database. Multi-user throughput and PostGIS index scaling benchmarks should be measured with Locust against realistic isolated load-test datasets.*
