"""Measure real latency percentiles against a running Crewline API instance."""

import os
import statistics
import time

import httpx

API_URL = os.environ.get("API_URL", "http://localhost:8000")
ITERATIONS = int(os.environ.get("BENCH_ITERATIONS", "50"))


def bench(client: httpx.Client, path: str) -> None:
    times_ms: list[float] = []
    errors = 0
    for _ in range(ITERATIONS):
        t0 = time.perf_counter()
        try:
            r = client.get(path)
            if r.status_code >= 400:
                errors += 1
        except Exception:
            errors += 1
        times_ms.append((time.perf_counter() - t0) * 1000.0)
    times_ms.sort()
    p50 = statistics.median(times_ms)
    p95 = times_ms[int(len(times_ms) * 0.95) - 1]
    p99 = times_ms[max(0, int(len(times_ms) * 0.99) - 1)]
    print(
        f"{path:28s}  n={ITERATIONS:3d}  err={errors}  p50={p50:6.2f}ms  p95={p95:6.2f}ms  p99={p99:6.2f}ms"
    )


def main() -> None:
    print(f"Benchmarking {API_URL} ({ITERATIONS} sequential requests per endpoint)")
    with httpx.Client(base_url=API_URL, timeout=10) as client:
        for path in (
            "/health/live",
            "/health/ready",
            "/api/v1/services/categories",
            "/api/v1/services",
            "/api/v1/professionals",
        ):
            bench(client, path)


if __name__ == "__main__":
    main()
