FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

COPY pyproject.toml ./
COPY apps ./apps
COPY database ./database
COPY alembic.ini ./
COPY scripts ./scripts

RUN pip install --upgrade pip && pip install . \
    && useradd -m -u 10001 crewline \
    && mkdir -p /app/uploads/private \
    && chown -R crewline:crewline /app

USER crewline
EXPOSE 8000

CMD ["uvicorn", "apps.api.src.main:app", "--host", "0.0.0.0", "--port", "8000"]
