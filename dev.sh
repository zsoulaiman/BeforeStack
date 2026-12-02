#!/usr/bin/env bash
# Dev stack wrapper — docker compose with the dev override (bind mounts + hot reload).
#
#   ./dev.sh up --build          # start (rebuild images)
#   ./dev.sh up -d               # start detached
#   ./dev.sh logs -f backend     # follow backend logs
#   ./dev.sh down                # stop
#
# Frontend: http://localhost:3000   Backend: http://localhost:8000
exec docker compose -f docker-compose.yml -f docker-compose.dev.yml "$@"
