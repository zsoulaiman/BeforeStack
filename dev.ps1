#!/usr/bin/env pwsh
# Dev stack wrapper — docker compose with the dev override (bind mounts + hot reload).
#
#   ./dev.ps1 up --build          # start (rebuild images)
#   ./dev.ps1 up -d               # start detached
#   ./dev.ps1 logs -f backend     # follow backend logs
#   ./dev.ps1 down                # stop
#
# Frontend: http://localhost:3000   Backend: http://localhost:8000
docker compose -f docker-compose.yml -f docker-compose.dev.yml @args
