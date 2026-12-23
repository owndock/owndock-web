#!/bin/sh
set -eu

image=${1:-owndock-web:test}
expected_version=${2:-0.0.0-test}
expected_commit=${3:-}
name=owndock-web-test-$$
temporary_directory=$(mktemp -d)

cleanup() {
  docker rm -f "$name" >/dev/null 2>&1 || true
  rm -rf "$temporary_directory"
}
trap cleanup EXIT INT TERM

docker run -d --name "$name" --add-host owndock-api:127.0.0.1 \
  -p 127.0.0.1::8080 "$image" >/dev/null

attempt=0
while [ "$attempt" -lt 30 ]; do
  status=$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{end}}' "$name")
  [ "$status" = healthy ] && break
  [ "$status" = unhealthy ] && {
    docker logs "$name" >&2
    exit 1
  }
  attempt=$((attempt + 1))
  sleep 1
done
[ "${status:-}" = healthy ] || {
  docker logs "$name" >&2
  printf '%s\n' 'production Web container did not become healthy' >&2
  exit 1
}

[ "$(docker inspect --format '{{.Config.User}}' "$name")" = nginx ] || {
  printf '%s\n' 'production Web container must run as nginx, not root' >&2
  exit 1
}

address=$(docker port "$name" 8080/tcp)
origin=http://$address
curl -fsS -D "$temporary_directory/release.headers" \
  -o "$temporary_directory/release.json" "$origin/release.json"
curl -fsS -D "$temporary_directory/spa.headers" \
  -o "$temporary_directory/spa.html" "$origin/overview"

grep -Fqi 'Cache-Control: no-cache, no-store, must-revalidate' "$temporary_directory/release.headers"
grep -Fqi "Content-Security-Policy: default-src 'self'" "$temporary_directory/spa.headers"
grep -Fqi 'X-Frame-Options: DENY' "$temporary_directory/spa.headers"
grep -Fq '<div id="root"></div>' "$temporary_directory/spa.html"
node -e '
  const fs = require("node:fs")
  const value = JSON.parse(fs.readFileSync(process.argv[1], "utf8"))
  const expectedVersion = process.argv[2]
  const expectedCommit = process.argv[3]
  if (value.schema_version !== "1.0.0" || value.version !== expectedVersion ||
      !/^[0-9a-f]{40}$/.test(value.commit) || value.api_contract_major !== 1 ||
      !/^sha256:[0-9a-f]{64}$/.test(value.openapi_sha256)) process.exit(1)
  if (expectedCommit && value.commit !== expectedCommit) process.exit(1)
' "$temporary_directory/release.json" "$expected_version" "$expected_commit"

[ -z "$(docker exec "$name" find /usr/share/nginx/html -type f -name '*.map' -print)" ] || {
  printf '%s\n' 'production Web image contains source maps' >&2
  exit 1
}

printf '%s\n' 'OwnDock Web production image passed non-root, health, manifest, SPA, CSP, cache, and source-map checks'
