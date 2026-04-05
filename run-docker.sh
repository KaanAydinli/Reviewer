#!/bin/bash

set -euo pipefail

NETWORK_NAME="team13-net"
BACKEND_CONTAINER="team13-backend"
FRONTEND_CONTAINER="team13-frontend"
BACKEND_IMAGE="team13_backend:latest"
FRONTEND_IMAGE="team13_frontend:latest"

ensure_network() {
  if ! docker network inspect "$NETWORK_NAME" >/dev/null 2>&1; then
    echo "Creating Docker network: $NETWORK_NAME"
    docker network create "$NETWORK_NAME" >/dev/null
  else
    echo "Docker network already exists: $NETWORK_NAME"
  fi
}

remove_if_exists() {
  local name="$1"
  if docker ps -a --format '{{.Names}}' | grep -qx "$name"; then
    docker rm -f "$name" >/dev/null
  fi
}

start_services() {
  ensure_network

  remove_if_exists "$BACKEND_CONTAINER"
  remove_if_exists "$FRONTEND_CONTAINER"

  echo "Starting backend container..."
  docker run -d \
    --name "$BACKEND_CONTAINER" \
    --network "$NETWORK_NAME" \
    -p 8000:8000 \
    -e PORT=8000 \
    -e CORS_ORIGINS=http://localhost:3000 \
    -e PLAYWRIGHT_BASE_URL=http://ai:2500 \
    -e PLAYWRIGHT_HANDSHAKE_HEADER=X-Playwright-Handshake \
    -e PLAYWRIGHT_HANDSHAKE_SECRET=local-dev-shared-secret \
    -e SECRET_KEY=local-dev-secret \
    -e DEBUG=true \
    -e DATABASE_URL=sqlite:///./team13_auth.db \
    "$BACKEND_IMAGE" >/dev/null

  echo "Starting frontend container..."
  docker run -d \
    --name "$FRONTEND_CONTAINER" \
    --network "$NETWORK_NAME" \
    -p 3000:3000 \
    -e PORT=3000 \
    -e NEXT_PUBLIC_API_URL=http://localhost:8000 \
    "$FRONTEND_IMAGE" >/dev/null

  echo "Done."
  echo "Frontend: http://localhost:3000"
  echo "Backend:  http://localhost:8000"
}

stop_services() {
  remove_if_exists "$FRONTEND_CONTAINER"
  remove_if_exists "$BACKEND_CONTAINER"
  echo "Stopped and removed frontend/backend containers."
}

show_status() {
  docker ps -a --filter "name=^/${BACKEND_CONTAINER}$" --filter "name=^/${FRONTEND_CONTAINER}$"
}

show_logs() {
  local target="${1:-all}"
  case "$target" in
    backend)
      docker logs -f "$BACKEND_CONTAINER"
      ;;
    frontend)
      docker logs -f "$FRONTEND_CONTAINER"
      ;;
    all)
      docker logs -f "$BACKEND_CONTAINER" &
      docker logs -f "$FRONTEND_CONTAINER"
      ;;
    *)
      echo "Unknown logs target: $target"
      echo "Use: ./run-docker.sh logs [backend|frontend|all]"
      exit 1
      ;;
  esac
}

usage() {
  cat <<EOF
Usage: ./run-docker.sh <command>

Commands:
  start             Create network if missing, then run frontend+backend
  stop              Stop and remove frontend+backend containers
  restart           Stop then start
  status            Show container status
  logs [service]    Follow logs: backend | frontend | all (default: all)

Notes:
  - Expects these images to exist locally:
      $BACKEND_IMAGE
      $FRONTEND_IMAGE
EOF
}

case "${1:-}" in
  start)
    start_services
    ;;
  stop)
    stop_services
    ;;
  restart)
    stop_services
    start_services
    ;;
  status)
    show_status
    ;;
  logs)
    show_logs "${2:-all}"
    ;;
  *)
    usage
    exit 1
    ;;
esac
