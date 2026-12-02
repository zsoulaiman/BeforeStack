# syntax=docker/dockerfile:1.7
# =============================================================================
# PiSales Backend (FastAPI / Diana)
#
# Build modes:
#   docker build -t pisales-backend:slim .
#       -> default slim image (~350 MB) — Diana chat, designer, GraphRAG.
#          The /diana/{query,plan,improve} endpoints still work; their ML-backed
#          predictions fall back to heuristics without the cognitive extras.
#
#   docker build -t pisales-backend:full --build-arg BUILD_EXTRAS=cognitive .
#       -> adds the Diana Cognitive Core ML libs (XGBoost / DoWhy).
#
# BuildKit cache mounts (`--mount=type=cache`) require:
#   DOCKER_BUILDKIT=1   (or recent docker; docker compose enables it by default)
# =============================================================================

ARG PYTHON_VERSION=3.11.10-slim-bookworm

# -----------------------------------------------------------------------------
# Stage 1 — builder: produce a prebuilt site-packages tree
# -----------------------------------------------------------------------------
FROM python:${PYTHON_VERSION} AS builder

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PIP_NO_CACHE_DIR=0 \
    UV_HTTP_TIMEOUT=120 \
    UV_LINK_MODE=copy

# Build-time only system libs (gcc / dev headers for psycopg2 wheel fallback,
# libpq-dev for psycopg2 from source if no wheel is available on this arch).
RUN --mount=type=cache,target=/var/cache/apt,sharing=locked \
    --mount=type=cache,target=/var/lib/apt,sharing=locked \
    apt-get update \
 && apt-get install -y --no-install-recommends \
        build-essential \
        gcc \
        libpq-dev \
        ca-certificates \
        curl \
 && rm -rf /var/lib/apt/lists/*

# Install uv (fast resolver + installer)
RUN --mount=type=cache,target=/root/.cache,sharing=locked \
    curl -LsSf https://astral.sh/uv/install.sh | sh \
 && cp /root/.local/bin/uv /usr/local/bin/uv

WORKDIR /build

# Copy lockfiles first for maximum layer cache reuse
COPY requirements.txt requirements-cognitive.txt requirements-multicloud.txt ./

# Install slim deps into a dedicated prefix that we can copy across stages
ENV VENV=/opt/venv
RUN python -m venv "$VENV"
ENV PATH="$VENV/bin:$PATH"

RUN --mount=type=cache,target=/root/.cache/uv,sharing=locked \
    uv pip install --python "$VENV/bin/python" -r requirements.txt

# Conditionally add the Diana Cognitive Core ML extras
ARG BUILD_EXTRAS=
RUN --mount=type=cache,target=/root/.cache/uv,sharing=locked \
    if [ "$BUILD_EXTRAS" = "cognitive" ]; then \
        echo ">>> Installing Diana Cognitive Core extras"; \
        uv pip install --python "$VENV/bin/python" -r requirements-cognitive.txt; \
    else \
        echo ">>> Slim build — skipping cognitive extras"; \
    fi

# Conditionally add the multi-cloud ops SDKs (Epic I-D: live aws.* / azure.*
# tool paths). Default off -> the tools still work via their deterministic mock
# fallback. Enable with --build-arg INSTALL_MULTICLOUD=1.
ARG INSTALL_MULTICLOUD=
RUN --mount=type=cache,target=/root/.cache/uv,sharing=locked \
    if [ -n "$INSTALL_MULTICLOUD" ]; then \
        echo ">>> Installing multi-cloud SDKs (boto3 + azure)"; \
        uv pip install --python "$VENV/bin/python" -r requirements-multicloud.txt; \
    else \
        echo ">>> Slim build — skipping multi-cloud SDKs (aws.*/azure.* run as mocks)"; \
    fi

# -----------------------------------------------------------------------------
# Stage 2 — runtime
# -----------------------------------------------------------------------------
FROM python:${PYTHON_VERSION} AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/opt/venv/bin:$PATH" \
    VIRTUAL_ENV="/opt/venv" \
    PORT=8000

# Runtime-only system libs:
#   libpq5      -> required by psycopg2 at runtime (no -dev)
#   ca-certs    -> outbound HTTPS
RUN --mount=type=cache,target=/var/cache/apt,sharing=locked \
    --mount=type=cache,target=/var/lib/apt,sharing=locked \
    apt-get update \
 && apt-get install -y --no-install-recommends \
        libpq5 \
        ca-certificates \
 && rm -rf /var/lib/apt/lists/*

# Non-root user
RUN groupadd --system --gid 1001 app \
 && useradd  --system --uid 1001 --gid app --create-home app

# Copy the prebuilt virtualenv from the builder stage
COPY --from=builder /opt/venv /opt/venv

WORKDIR /app

# Copy only the source files actually needed at runtime
# (everything else is excluded by .dockerignore)
COPY --chown=app:app docker-entrypoint.sh ./
COPY --chown=app:app *.py ./
COPY --chown=app:app schema.sql graphrag_schema.yaml ./
COPY --chown=app:app graphrag/   ./graphrag/
COPY --chown=app:app worldmodel/ ./worldmodel/
COPY --chown=app:app diana/      ./diana/
COPY --chown=app:app tools/      ./tools/
# Domain packages extracted from main.py during the architecture overhaul
COPY --chown=app:app config/     ./config/
COPY --chown=app:app repositories/ ./repositories/
COPY --chown=app:app runtime/    ./runtime/
COPY --chown=app:app skills/     ./skills/
COPY --chown=app:app guards/     ./guards/
COPY --chown=app:app core/       ./core/
COPY --chown=app:app routers/    ./routers/
COPY --chown=app:app catalog/    ./catalog/
COPY --chown=app:app services/   ./services/
COPY --chown=app:app agents/     ./agents/
COPY --chown=app:app api/        ./api/
COPY --chown=app:app proposal_fill/ ./proposal_fill/
COPY --chown=app:app migrations/ ./migrations/

# Runtime mutable directories
RUN mkdir -p /app/architecture_states /app/static /app/RAG/data /app/RAG/backups /app/uploads \
 && chown -R app:app /app \
 && chmod +x /app/docker-entrypoint.sh

USER app

EXPOSE 8000

# Pure-python healthcheck (no curl in the runtime image)
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
    CMD python -c "import urllib.request,sys;\
sys.exit(0 if urllib.request.urlopen('http://localhost:8000/health',timeout=5).status==200 else 1)" \
        || exit 1

ENTRYPOINT ["/app/docker-entrypoint.sh"]
