FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

# Patch base OS packages to eliminate fixable HIGH/CRITICAL CVEs.
RUN apt-get update \
    && apt-get upgrade -y --no-install-recommends \
    && rm -rf /var/lib/apt/lists/*

COPY pyproject.toml ./
COPY apps/__init__.py ./apps/__init__.py
COPY apps/api/ ./apps/api/
COPY apps/worker/ ./apps/worker/
COPY database/ ./database/
COPY alembic.ini ./
COPY scripts/ ./scripts/

# Upgrade packaging tools past CVE-2025-47273 (setuptools >= 78.1.1), install Crewline,
# then remove unused build tools and verify no vulnerable setuptools metadata remains.
RUN pip install --upgrade pip "setuptools>=78.1.1" wheel \
    && pip install --no-build-isolation . \
    && pip uninstall -y setuptools wheel \
    && find / -iname '*setuptools*70*' -exec rm -rf {} + 2>/dev/null || true \
    && rm -rf /usr/local/lib/python3.12/ensurepip/_bundled/setuptools-*.whl \
    && useradd -m -u 10001 crewline \
    && mkdir -p /app/uploads/private \
    && chown -R crewline:crewline /app

USER crewline
EXPOSE 8000

CMD ["uvicorn", "apps.api.src.main:app", "--host", "0.0.0.0", "--port", "8000"]
