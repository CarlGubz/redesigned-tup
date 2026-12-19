#!/usr/bin/env bash
# Runs ON THE SERVER. Called by .github/workflows/_deploy.yml over SSH:
#
#   echo "$REGISTRY_TOKEN" | ssh host bash DEPLOY_PATH/remote-deploy.sh <env> <backend-image> <frontend-image> <registry-user>
#
# The registry token is read from stdin so it never shows up in `ps` output.
# Steps: log in to GHCR -> pull -> restart nginx + uvicorn -> health check
#        -> roll back to the previous images if the health check fails.
set -euo pipefail

DEPLOY_ENV="${1:?environment name required}"
BACKEND_IMAGE="${2:?backend image required}"
FRONTEND_IMAGE="${3:?frontend image required}"
REGISTRY_USER="${4:?registry user required}"
REGISTRY="ghcr.io"
HEALTH_RETRIES="${HEALTH_RETRIES:-30}"   # x 5 s = 2.5 min

IFS= read -r REGISTRY_TOKEN || true

cd "$(dirname "$0")"

if [[ ! -f .env ]]; then
  echo "::error::$(pwd)/.env is missing. Create it from .env.example before the first deploy." >&2
  exit 1
fi

project="tup-${DEPLOY_ENV}"
compose() {
  docker compose --project-name "$project" --env-file .env --env-file images.env \
    -f docker-compose.deploy.yml "$@"
}

port="$(grep -E '^FRONTEND_PORT=' .env | tail -n 1 | cut -d= -f2- | tr -d "[:space:]\"'" || true)"
port="${port:-8080}"

if [[ -n "$REGISTRY_TOKEN" ]]; then
  echo "$REGISTRY_TOKEN" | docker login "$REGISTRY" -u "$REGISTRY_USER" --password-stdin >/dev/null
  trap 'docker logout "$REGISTRY" >/dev/null 2>&1 || true' EXIT
fi

previous=""
if [[ -f images.env ]]; then
  cp images.env images.env.previous
  previous="yes"
fi

printf 'BACKEND_IMAGE=%s\nFRONTEND_IMAGE=%s\n' "$BACKEND_IMAGE" "$FRONTEND_IMAGE" > images.env
echo "==> [${DEPLOY_ENV}] backend:  ${BACKEND_IMAGE}"
echo "==> [${DEPLOY_ENV}] frontend: ${FRONTEND_IMAGE}"

compose pull backend frontend
compose up -d --remove-orphans

health_check() {
  local i
  for ((i = 1; i <= HEALTH_RETRIES; i++)); do
    # Goes through nginx to uvicorn, so it proves both are serving.
    if curl -fsS --max-time 5 "http://127.0.0.1:${port}/api/health/" >/dev/null; then
      return 0
    fi
    sleep 5
  done
  return 1
}

if health_check; then
  echo "==> [${DEPLOY_ENV}] healthy at http://127.0.0.1:${port}/api/health/"
  docker image prune -f >/dev/null || true
  exit 0
fi

echo "::error::[${DEPLOY_ENV}] health check failed. Recent logs:" >&2
compose logs --tail 80 backend frontend >&2 || true

if [[ -n "$previous" ]]; then
  echo "==> [${DEPLOY_ENV}] rolling back to the previous images" >&2
  mv images.env.previous images.env
  compose up -d --remove-orphans
  if health_check; then
    echo "==> [${DEPLOY_ENV}] rollback is healthy" >&2
  else
    echo "::error::[${DEPLOY_ENV}] rollback is ALSO unhealthy, manual action needed" >&2
  fi
fi
exit 1
