FROM python:3.12-slim AS builder

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /build

RUN apt-get update \
    && apt-get upgrade -y --no-install-recommends \
    && rm -rf /var/lib/apt/lists/* \
    && python -m venv /opt/venv

ENV PATH="/opt/venv/bin:$PATH"

COPY pyproject.toml ./
COPY apps/__init__.py ./apps/__init__.py
COPY apps/api/ ./apps/api/
COPY apps/worker/ ./apps/worker/
COPY database/ ./database/
COPY alembic.ini ./
COPY scripts/ ./scripts/

RUN pip install --upgrade pip "setuptools>=78.1.1" wheel \
    && pip install --no-build-isolation . \
    && pip uninstall -y pip setuptools wheel

FROM python:3.12-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/opt/venv/bin:$PATH"

WORKDIR /app

# Patch OS packages and remove unused pip/ensurepip from runtime to reduce attack surface.
RUN apt-get update \
    && apt-get upgrade -y --no-install-recommends \
    && rm -rf /var/lib/apt/lists/* \
    && rm -rf /usr/local/lib/python3.12/site-packages/pip* \
              /usr/local/lib/python3.12/ensurepip \
              /usr/local/bin/pip* \
    && useradd -m -u 10001 crewline \
    && mkdir -p /app/uploads/private \
    && chown -R crewline:crewline /app

COPY --from=builder /opt/venv /opt/venv
COPY --chown=crewline:crewline apps/__init__.py ./apps/__init__.py
COPY --chown=crewline:crewline apps/api/ ./apps/api/
COPY --chown=crewline:crewline apps/worker/ ./apps/worker/
COPY --chown=crewline:crewline database/ ./database/
COPY --chown=crewline:crewline alembic.ini ./
COPY --chown=crewline:crewline scripts/ ./scripts/

USER crewline
EXPOSE 8000

CMD ["uvicorn", "apps.api.src.main:app", "--host", "0.0.0.0", "--port", "8000"]
