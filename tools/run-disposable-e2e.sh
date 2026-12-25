#!/bin/sh
set -eu

script_directory=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
web_directory=$(CDPATH= cd -- "$script_directory/.." && pwd)
backend_directory=${OWNDOCK_BACKEND_DIR:-}
if [ -z "$backend_directory" ]; then
  go_workspace=$(go env GOPATH)
  backend_directory=$go_workspace/src/owndock
fi
backend_directory=$(CDPATH= cd -- "$backend_directory" && pwd)

for command in awk curl docker go npm openssl; do
  command -v "$command" >/dev/null 2>&1 || {
    echo "$command is required" >&2
    exit 2
  }
done
docker compose version >/dev/null
test -f "$backend_directory/Dockerfile"
test -f "$backend_directory/deploy/community.compose.yaml"

temporary_root=$(CDPATH= cd -- "${TMPDIR:-/tmp}" && pwd -P)
test_directory=$(mktemp -d "$temporary_root/owndock-web-e2e.XXXXXX")
case "$test_directory" in
  "$temporary_root"/owndock-web-e2e.*) ;;
  *) echo "unexpected temporary directory: $test_directory" >&2; exit 2 ;;
esac

project=owndock-web-e2e-$$
image=owndock-web-e2e:$$
secret_directory=$test_directory/secrets
config_file=$test_directory/config.yaml
compose_file=$backend_directory/deploy/community.compose.yaml
observability_file=$backend_directory/deploy/observability.compose.yaml
override_file=$web_directory/e2e/disposable.compose.yaml
http_port=$((18000 + ($$ % 20000)))
prometheus_port=$((30000 + ($$ % 10000)))
web_port=$((40000 + ($$ % 20000)))

cleanup() {
  COMPOSE_PROJECT_NAME=$project docker compose --project-directory "$backend_directory/deploy" \
    -f "$compose_file" -f "$observability_file" -f "$override_file" down --volumes --remove-orphans >/dev/null 2>&1 || true
  docker image rm "$image" >/dev/null 2>&1 || true
  case "$test_directory" in
    "$temporary_root"/owndock-web-e2e.*) rm -rf "$test_directory" ;;
  esac
}
trap cleanup EXIT HUP INT TERM

# Optional explicit subnets when Docker Desktop has exhausted its default pools.
# Compose still owns both temporary networks and rejects overlapping allocations.
if [ -n "${OWNDOCK_E2E_DATA_SUBNET:-}${OWNDOCK_E2E_INGRESS_SUBNET:-}" ]; then
  cp "$override_file" "$test_directory/networks.yaml"
  override_file=$test_directory/networks.yaml
  cat >>"$override_file" <<'NETWORKS'

networks:
  data:
    ipam:
      config:
        - subnet: "${OWNDOCK_E2E_DATA_SUBNET:?set both E2E subnets}"
  ingress:
    ipam:
      config:
        - subnet: "${OWNDOCK_E2E_INGRESS_SUBNET:?set both E2E subnets}"
NETWORKS
fi

awk -v origin="http://127.0.0.1:$web_port" '
  /cors_allowed_origins: \[\]/ {
    print "    cors_allowed_origins:"
    print "      - " origin
    next
  }
  { print }
' "$backend_directory/deploy/community.observability.config.yaml" >"$config_file"
chmod 0600 "$config_file"
sh "$backend_directory/deploy/prepare-community-secrets.sh" "$secret_directory" >/dev/null

docker build --file "$backend_directory/Dockerfile" \
  --build-arg VERSION=0.1.0 --build-arg COMMIT=web-e2e --build-arg BUILD_TIME=2026-10-02T00:00:00Z \
  --tag "$image" "$backend_directory"

export COMPOSE_PROJECT_NAME=$project
export OWNDOCK_SERVER_IMAGE=$image
export OWNDOCK_HTTP_PORT=$http_port
export OWNDOCK_E2E_PROMETHEUS_PORT=$prometheus_port
export OWNDOCK_E2E_CONFIG_PATH=$config_file
export OWNDOCK_MONGODB_KEYFILE_PATH=$secret_directory/mongodb-keyfile
export OWNDOCK_MONGODB_ROOT_USERNAME_PATH=$secret_directory/mongodb-root-username
export OWNDOCK_MONGODB_ROOT_PASSWORD_PATH=$secret_directory/mongodb-root-password
export OWNDOCK_MONGODB_APP_PASSWORD_PATH=$secret_directory/mongodb-app-password
export OWNDOCK_MONGODB_TOOLS_PASSWORD_PATH=$secret_directory/mongodb-tools-password
export OWNDOCK_BOOTSTRAP_TOKEN_PATH=$secret_directory/owndock-bootstrap-token
export OWNDOCK_MONGODB_URI_PATH=$secret_directory/owndock-mongodb-uri
export OWNDOCK_MONGODB_TOOLS_CONFIG_PATH=$secret_directory/owndock-mongodb-tools.yaml

if ! docker compose --project-directory "$backend_directory/deploy" \
  -f "$compose_file" -f "$observability_file" -f "$override_file" up -d; then
  docker compose --project-directory "$backend_directory/deploy" \
    -f "$compose_file" -f "$observability_file" -f "$override_file" logs --no-color --tail 100 >&2
  exit 1
fi

attempt=0
while [ "$attempt" -lt 90 ]; do
  if curl --fail --silent --show-error "http://127.0.0.1:$http_port/readyz" >/dev/null 2>&1; then
    break
  fi
  attempt=$((attempt + 1))
  sleep 1
done
if [ "$attempt" -eq 90 ]; then
  docker compose --project-directory "$backend_directory/deploy" \
    -f "$compose_file" -f "$observability_file" -f "$override_file" logs --no-color --tail 100 >&2
  exit 1
fi

attempt=0
while [ "$attempt" -lt 30 ]; do
  if curl --fail --silent --show-error "http://127.0.0.1:$prometheus_port/-/ready" >/dev/null 2>&1; then
    break
  fi
  attempt=$((attempt + 1))
  sleep 1
done
if [ "$attempt" -eq 30 ]; then
  docker compose --project-directory "$backend_directory/deploy" \
    -f "$compose_file" -f "$observability_file" -f "$override_file" logs --no-color --tail 100 prometheus >&2
  exit 1
fi

export OWNDOCK_API_URL=http://127.0.0.1:$http_port
export OWNDOCK_WEB_PORT=$web_port
export OWNDOCK_REUSE_WEB_SERVER=false
export OWNDOCK_E2E_PROMETHEUS_URL=http://127.0.0.1:$prometheus_port
export OWNDOCK_E2E_BOOTSTRAP_TOKEN
OWNDOCK_E2E_BOOTSTRAP_TOKEN=$(tr -d '\r\n' <"$OWNDOCK_BOOTSTRAP_TOKEN_PATH")
cd "$web_directory"
npm run test:e2e:disposable
