# syntax=docker/dockerfile:1.7
# =============================================================================
# Pricing Agent — prices GCP workloads on the official Google Cloud Pricing
# Calculator with a headless browser driven by Claude.
#
# The base image tag MUST equal the `playwright` version pinned in
# pyproject.toml: the Chromium build and its system libraries are tied to it.
# =============================================================================
FROM mcr.microsoft.com/playwright/python:v1.62.0-noble

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_LINK_MODE=copy \
    UV_COMPILE_BYTECODE=1 \
    VIRTUAL_ENV=/opt/venv \
    PATH="/opt/venv/bin:$PATH" \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright \
    PRICING_RECIPE_DIR=/app/data/recipes

COPY --from=ghcr.io/astral-sh/uv:0.8.13 /uv /usr/local/bin/uv

WORKDIR /app
# Dependencies from the hash-pinned lock first (reproducible, cacheable layer),
# then the package itself without re-resolving anything.
COPY requirements.lock ./
RUN --mount=type=cache,target=/root/.cache/uv \
    uv venv /opt/venv \
 && uv pip install --python /opt/venv/bin/python --require-hashes -r requirements.lock
COPY pyproject.toml ./
COPY src ./src
RUN --mount=type=cache,target=/root/.cache/uv \
    uv pip install --python /opt/venv/bin/python --no-deps .

# pwuser is the unprivileged user shipped with the Playwright image.
RUN mkdir -p /app/data/recipes && chown -R pwuser:pwuser /app/data
USER pwuser

EXPOSE 8100

HEALTHCHECK --interval=30s --timeout=10s --start-period=20s --retries=3 \
    CMD python -c "import urllib.request,sys;\
sys.exit(0 if urllib.request.urlopen('http://localhost:8100/healthz',timeout=5).status==200 else 1)" \
        || exit 1

CMD ["uvicorn", "pricing_agent.service:app", "--host", "0.0.0.0", "--port", "8100", "--no-access-log"]
