# syntax=docker/dockerfile:1.7
# =============================================================================
# PiSales Frontend (Next.js 15 standalone output)
#
# Three stages: deps -> builder -> runner. The runner image only contains the
# Next.js standalone server + .next/static + public/ — no full node_modules.
#
# BuildKit is required for cache mounts:
#   DOCKER_BUILDKIT=1   (docker compose enables it by default)
# =============================================================================

ARG NODE_VERSION=20.18-alpine

# -----------------------------------------------------------------------------
# Stage 1 — deps: install npm packages with a persistent cache
# -----------------------------------------------------------------------------
FROM node:${NODE_VERSION} AS deps

# libc6-compat is needed by some optional native modules (e.g. sharp fallback)
RUN apk add --no-cache libc6-compat

WORKDIR /app

COPY package.json package-lock.json* ./

# Persistent npm cache — survives between builds
RUN --mount=type=cache,target=/root/.npm,sharing=locked \
    npm ci --no-audit --no-fund --prefer-offline

# -----------------------------------------------------------------------------
# Stage 2 — builder: compile the Next.js app
# -----------------------------------------------------------------------------
FROM node:${NODE_VERSION} AS builder

WORKDIR /app

# Reuse node_modules from deps
COPY --from=deps /app/node_modules ./node_modules

# Source (filtered by .dockerignore)
COPY . .

ENV NEXT_TELEMETRY_DISABLED=1 \
    NODE_ENV=production

# Persistent .next/cache — speeds up incremental rebuilds
RUN --mount=type=cache,target=/app/.next/cache,sharing=locked \
    npm run build

# -----------------------------------------------------------------------------
# Stage 3 — runner: minimal production image
#   Uses Next.js `output: 'standalone'` so no full node_modules is shipped.
# -----------------------------------------------------------------------------
FROM node:${NODE_VERSION} AS runner

WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

# Non-root user
RUN addgroup --system --gid 1001 nodejs \
 && adduser  --system --uid 1001 nextjs \
 && mkdir -p /app/uploads \
 && chown nextjs:nodejs /app/uploads

# Standalone server bundle (includes the minimal node_modules it needs)
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
# Static assets and public files
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

# next.config.js is needed by the standalone server at runtime for serverExternalPackages, etc.
COPY --from=builder --chown=nextjs:nodejs /app/next.config.js ./next.config.js

USER nextjs

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
    CMD node -e "require('http').get('http://localhost:3000', (r) => { process.exit(r.statusCode === 200 ? 0 : 1) }).on('error', () => process.exit(1))"

CMD ["node", "server.js"]
