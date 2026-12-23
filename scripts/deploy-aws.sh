#!/usr/bin/env bash
set -euo pipefail

# Versioned AWS EC2 deployment & automatic rollback script (executed via AWS SSM)
# Registry credentials (DOCKERHUB_USERNAME, DOCKERHUB_TOKEN, GHCR_OWNER, GHCR_READ_TOKEN)
# are read from /opt/nexora-ai/.env.cloud on EC2 so they never appear in SSM Command History or CloudTrail.
#
# Required environment variables passed at runtime:
#   NEW_IMAGE_TAG       - Commit SHA tag to deploy
# Optional:
#   APP_DIR             - Deployment directory on EC2 (default: /opt/nexora-ai)

APP_DIR="${APP_DIR:-/opt/nexora-ai}"
COMPOSE_FILE="${APP_DIR}/compose.cloud.yaml"
ENV_FILE="${APP_DIR}/.env.cloud"
STATE_DIR="${APP_DIR}/.deploy_state"
CURRENT_TAG_FILE="${STATE_DIR}/current_image_tag"
PREVIOUS_TAG_FILE="${STATE_DIR}/previous_image_tag"

: "${NEW_IMAGE_TAG:?Set NEW_IMAGE_TAG}"

if [[ ! -f "${ENV_FILE}" ]]; then
  echo "ERROR: ${ENV_FILE} not found on EC2 host." >&2
  exit 1
fi
if [[ ! -f "${COMPOSE_FILE}" ]]; then
  echo "ERROR: ${COMPOSE_FILE} not found on EC2 host." >&2
  exit 1
fi

mkdir -p "${STATE_DIR}"
chmod 700 "${STATE_DIR}"

PREV_TAG=""
if [[ -f "${CURRENT_TAG_FILE}" ]]; then
  PREV_TAG="$(tr -d '[:space:]' < "${CURRENT_TAG_FILE}")"
fi

get_env_val() {
  local key="$1"
  grep -E "^${key}=" "${ENV_FILE}" | head -n1 | cut -d'=' -f2- | tr -d '\r"'"'"' ' || true
}

API_DOMAIN="$(get_env_val API_DOMAIN)"
DOCKERHUB_USERNAME="$(get_env_val DOCKERHUB_USERNAME)"
DOCKERHUB_TOKEN="$(get_env_val DOCKERHUB_TOKEN)"
GHCR_OWNER="$(get_env_val GHCR_OWNER)"
GHCR_READ_TOKEN="$(get_env_val GHCR_READ_TOKEN)"

: "${API_DOMAIN:?API_DOMAIN is not set in ${ENV_FILE}}"
: "${DOCKERHUB_USERNAME:?DOCKERHUB_USERNAME is not set in ${ENV_FILE}}"
: "${DOCKERHUB_TOKEN:?DOCKERHUB_TOKEN is not set in ${ENV_FILE}}"
: "${GHCR_OWNER:?GHCR_OWNER is not set in ${ENV_FILE}}"
: "${GHCR_READ_TOKEN:?GHCR_READ_TOKEN is not set in ${ENV_FILE}}"

export DOCKERHUB_USERNAME
export GHCR_OWNER
export IMAGE_TAG="${NEW_IMAGE_TAG}"

cleanup() {
  unset DOCKERHUB_TOKEN GHCR_READ_TOKEN || true
  docker logout >/dev/null 2>&1 || true
  docker logout ghcr.io >/dev/null 2>&1 || true
}
trap cleanup EXIT

echo "[1/5] Authenticating with Docker Hub and GHCR..."
printf '%s' "${DOCKERHUB_TOKEN}" | docker login -u "${DOCKERHUB_USERNAME}" --password-stdin >/dev/null
printf '%s' "${GHCR_READ_TOKEN}" | docker login ghcr.io -u "${GHCR_OWNER}" --password-stdin >/dev/null

echo "[2/5] Pulling images for tag ${NEW_IMAGE_TAG}..."
docker compose --env-file "${ENV_FILE}" -f "${COMPOSE_FILE}" pull

verify_deployment() {
  local max_attempts=30
  local attempt=1
  echo "Waiting for containers to become healthy..."
  while (( attempt <= max_attempts )); do
    local unhealthy
    unhealthy="$(docker compose --env-file "${ENV_FILE}" -f "${COMPOSE_FILE}" ps --format json \
      | python3 -c "import sys, json
bad = []
for line in sys.stdin:
    line = line.strip()
    if not line: continue
    c = json.loads(line)
    state = c.get('State', '')
    health = c.get('Health', '')
    if state != 'running' or (health and health != 'healthy'):
        bad.append(f\"{c.get('Service')}:{state}/{health}\")
print(' '.join(bad))" 2>/dev/null || echo "parse-error")"

    if [[ -z "${unhealthy}" ]]; then
      echo "All containers are running and healthy."
      break
    fi
    if (( attempt == max_attempts )); then
      echo "ERROR: Containers did not become healthy in time: ${unhealthy}" >&2
      return 1
    fi
    sleep 5
    ((attempt++))
  done

  echo "Verifying HTTPS and API health endpoints on https://${API_DOMAIN}..."
  curl -fsS --max-time 10 "https://${API_DOMAIN}/health" >/dev/null
  curl -fsS --max-time 10 "https://${API_DOMAIN}/api/chat/health" >/dev/null
  curl -fsS --max-time 10 "https://${API_DOMAIN}/api/status" >/dev/null
  echo "HTTPS and API health checks passed."
  return 0
}

echo "[3/5] Starting updated stack..."
docker compose --env-file "${ENV_FILE}" -f "${COMPOSE_FILE}" up -d --remove-orphans

if verify_deployment; then
  echo "[4/5] Recording successful deployment state..."
  if [[ -n "${PREV_TAG}" && "${PREV_TAG}" != "${NEW_IMAGE_TAG}" ]]; then
    printf '%s\n' "${PREV_TAG}" > "${PREVIOUS_TAG_FILE}"
  fi
  printf '%s\n' "${NEW_IMAGE_TAG}" > "${CURRENT_TAG_FILE}"

  echo "[5/5] Actual container memory & CPU usage:"
  docker stats --no-stream --format "table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.MemPerc}}"
  docker image prune -f --filter "until=168h" >/dev/null 2>&1 || true
  echo "Deployment succeeded for ${NEW_IMAGE_TAG}."
  exit 0
fi

echo "ERROR: Health verification failed for ${NEW_IMAGE_TAG}." >&2
docker compose --env-file "${ENV_FILE}" -f "${COMPOSE_FILE}" logs --tail=30 api rag worker caddy || true

if [[ -z "${PREV_TAG}" || "${PREV_TAG}" == "${NEW_IMAGE_TAG}" ]]; then
  echo "First-time deployment failed (no previous image tag to roll back to). Stopping failed containers..." >&2
  docker compose --env-file "${ENV_FILE}" -f "${COMPOSE_FILE}" down --remove-orphans || true
  exit 1
fi

echo "Initiating automatic rollback to previous tag ${PREV_TAG}..." >&2
export IMAGE_TAG="${PREV_TAG}"
docker compose --env-file "${ENV_FILE}" -f "${COMPOSE_FILE}" pull || true
docker compose --env-file "${ENV_FILE}" -f "${COMPOSE_FILE}" up -d --remove-orphans

if verify_deployment; then
  echo "Rollback to ${PREV_TAG} succeeded. Failing pipeline to block frontend deployment." >&2
else
  echo "CRITICAL: Rollback to ${PREV_TAG} also failed health verification!" >&2
fi
exit 1
