"""Locust load test suite for Crewline API.

Do NOT run against production without explicit authorization and capacity planning.
Use against an isolated local or staging instance.

Usage:
    D:\\Crewline\\.venv\\Scripts\\python.exe -m locust -f loadtests/locustfile.py --host http://localhost:8000
"""

from locust import HttpUser, between, task


class PublicMarketplaceUser(HttpUser):
    """Simulates anonymous browsing, catalog reads, and PostGIS matching searches."""

    wait_time = between(0.5, 2.0)

    def on_start(self) -> None:
        resp = self.client.get("/api/v1/services")
        services = resp.json() if resp.status_code == 200 else []
        self.service_id = services[0]["id"] if services else None

    @task(3)
    def health_live(self) -> None:
        self.client.get("/health/live", name="/health/live")

    @task(4)
    def list_categories(self) -> None:
        self.client.get("/api/v1/services/categories", name="/api/v1/services/categories")

    @task(4)
    def list_services(self) -> None:
        self.client.get("/api/v1/services", name="/api/v1/services")

    @task(3)
    def list_professionals(self) -> None:
        self.client.get("/api/v1/professionals?page=1&page_size=20", name="/api/v1/professionals")

    @task(2)
    def matching_search(self) -> None:
        if not self.service_id:
            return
        self.client.get(
            f"/api/v1/matching/search?service_id={self.service_id}&lat=12.9716&lng=77.5946&radius_km=25",
            name="/api/v1/matching/search",
        )
