"""Realistic Locust load test suite for Crewline API.

Safety guard: refuses to run against non-local hosts unless ALLOW_NONLOCAL_LOADTEST=true
is explicitly set. Never run against production without authorization.

Usage (isolated local/staging instance):
    D:\\Crewline\\.venv\\Scripts\\python.exe -m locust -f loadtests/locustfile.py --host http://127.0.0.1:8000
"""

import os
from urllib.parse import urlparse

from locust import HttpUser, between, events, task

_LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}


@events.test_start.add_listener
def _guard_against_accidental_prod(environment, **_kwargs) -> None:
    host = environment.host or ""
    hostname = urlparse(host).hostname or ""
    if hostname not in _LOCAL_HOSTS and os.environ.get("ALLOW_NONLOCAL_LOADTEST") != "true":
        raise RuntimeError(
            f"Refusing to load-test non-local host '{host}'. "
            "Use an isolated local/staging environment or set ALLOW_NONLOCAL_LOADTEST=true."
        )


class PublicMarketplaceUser(HttpUser):
    """Weighted anonymous customer traffic: catalog browsing, discovery, and PostGIS matching."""

    weight = 4
    wait_time = between(0.5, 2.0)

    def on_start(self) -> None:
        resp = self.client.get("/api/v1/services", name="/api/v1/services [init]")
        services = resp.json() if resp.status_code == 200 else []
        self.service_id = services[0]["id"] if services else None

    @task(2)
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

    @task(5)
    def matching_search(self) -> None:
        if not self.service_id:
            return
        self.client.get(
            f"/api/v1/matching/search?service_id={self.service_id}"
            "&lat=12.9716&lng=77.5946&radius_km=25",
            name="/api/v1/matching/search",
        )


class AuthenticatedReadUser(HttpUser):
    """Optional authenticated read workload using pre-created isolated loadtest credentials.

    Set LOADTEST_EMAIL and LOADTEST_PASSWORD in env to enable; otherwise idles cleanly
    without writing fake users into the database.
    """

    weight = 1
    wait_time = between(1.0, 3.0)

    def on_start(self) -> None:
        email = os.environ.get("LOADTEST_EMAIL")
        password = os.environ.get("LOADTEST_PASSWORD")
        self.headers: dict[str, str] = {}
        if not email or not password:
            return
        resp = self.client.post(
            "/api/v1/auth/login",
            json={"email": email, "password": password},
            name="/api/v1/auth/login",
        )
        if resp.status_code == 200:
            self.headers = {"Authorization": f"Bearer {resp.json()['access_token']}"}

    @task(2)
    def read_profile(self) -> None:
        if self.headers:
            self.client.get("/api/v1/users/me", headers=self.headers, name="/api/v1/users/me")

    @task(3)
    def read_bookings(self) -> None:
        if self.headers:
            self.client.get(
                "/api/v1/bookings/my?role_scope=customer&page=1&page_size=20",
                headers=self.headers,
                name="/api/v1/bookings/my",
            )

    @task(2)
    def read_notifications(self) -> None:
        if self.headers:
            self.client.get(
                "/api/v1/notifications/unread-count",
                headers=self.headers,
                name="/api/v1/notifications/unread-count",
            )
