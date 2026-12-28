import json
import time
from functools import lru_cache
from typing import Any

import redis

from apps.api.src.core.config import get_settings
from apps.api.src.core.logging import get_logger

logger = get_logger("redis")


class RedisService:
    """Graceful Redis wrapper for namespaced caching and rate limiting."""

    def __init__(self, url: str, enabled: bool = True) -> None:
        self._enabled = enabled
        self._url = url
        self._client: redis.Redis[str] | None = None
        if enabled:
            try:
                self._client = redis.Redis.from_url(
                    url,
                    decode_responses=True,
                    socket_connect_timeout=1.5,
                    socket_timeout=1.5,
                )
            except Exception as exc:
                logger.warning("redis_init_failed", error=str(exc))
                self._client = None

    def ping(self) -> bool:
        if not self._enabled or self._client is None:
            return False
        try:
            return bool(self._client.ping())
        except Exception:
            return False

    def cache_get(self, namespace: str, key: str) -> Any | None:
        if not self._enabled or self._client is None:
            return None
        try:
            raw = self._client.get(f"crewline:{namespace}:{key}")
            return json.loads(raw) if raw is not None else None
        except Exception as exc:
            logger.warning("redis_cache_get_failed", namespace=namespace, error=str(exc))
            return None

    def cache_set(self, namespace: str, key: str, value: Any, ttl_seconds: int = 120) -> None:
        if not self._enabled or self._client is None:
            return
        try:
            self._client.setex(f"crewline:{namespace}:{key}", ttl_seconds, json.dumps(value))
        except Exception as exc:
            logger.warning("redis_cache_set_failed", namespace=namespace, error=str(exc))

    def cache_delete(self, namespace: str, key: str) -> None:
        if not self._enabled or self._client is None:
            return
        try:
            self._client.delete(f"crewline:{namespace}:{key}")
        except Exception as exc:
            logger.warning("redis_cache_delete_failed", namespace=namespace, error=str(exc))

    def check_rate_limit(
        self, bucket: str, identifier: str, limit: int, window_seconds: int = 60
    ) -> tuple[bool, int]:
        """Fixed-window atomic counter. Returns (allowed, retry_after_seconds)."""
        if not self._enabled or self._client is None:
            return True, 0
        now_window = int(time.time()) // window_seconds
        redis_key = f"crewline:rl:{bucket}:{identifier}:{now_window}"
        try:
            pipe = self._client.pipeline()
            pipe.incr(redis_key)
            pipe.expire(redis_key, window_seconds + 5)
            count, _ = pipe.execute()
            if int(count) > limit:
                retry_after = window_seconds - (int(time.time()) % window_seconds)
                return False, max(1, retry_after)
            return True, 0
        except Exception as exc:
            # Fail open gracefully if Redis is unavailable so core API stays usable
            logger.warning("redis_rate_limit_unavailable", bucket=bucket, error=str(exc))
            return True, 0


@lru_cache(maxsize=1)
def get_redis() -> RedisService:
    settings = get_settings()
    return RedisService(url=settings.redis_url, enabled=settings.redis_enabled)
