#!/usr/bin/env bash
set -euo pipefail

image="${1:?Usage: smokeImage.sh IMAGE}"
smoke_name="lobehub-smoke-${GITHUB_RUN_ID:-$$}-${GITHUB_RUN_ATTEMPT:-1}"
postgres_name="${smoke_name}-postgres"
redis_name="${smoke_name}-redis"
app_name="${smoke_name}-app"

cleanup() {
  result=$?
  trap - EXIT
  if [ "$result" -ne 0 ]; then
    docker inspect --format '{{json .State}}' "$app_name" 2>/dev/null || true
    docker logs --tail 100 "$app_name" 2>/dev/null || true
    docker logs --tail 40 "$postgres_name" 2>/dev/null || true
  fi
  docker rm --force --volumes "$app_name" "$postgres_name" "$redis_name" >/dev/null 2>&1 || true
  docker network rm "$smoke_name" >/dev/null 2>&1 || true
  exit "$result"
}
trap cleanup EXIT
trap 'echo "Smoke check failed at line $LINENO" >&2' ERR

docker pull "$image"
docker run --rm --memory 512m --cpus 1 --entrypoint node "$image" -e '
  const fs = require("node:fs");
  const required = [
    "/app/server.js", "/app/startServer.js", "/app/docker.cjs",
    "/app/migrations/meta/_journal.json",
    "/app/dist/file-parse-worker/fileParseWorker.mjs",
    "/app/public/_spa", "/app/public/_spa-share", "/app/public/_spa-workbench",
    "/app/fts-search-elasticsearch-reindex.cjs",
    "/app/fts-search-elasticsearch-sync.cjs",
    "/app/fts-search-ineligible-message-cleanup.cjs",
    "/app/fts-search-pg-search-cleanup.cjs",
    "/app/s3-orphan-cleanup.cjs",
    "/usr/local/bin/ffmpeg",
    "/app/dist/file-parse-worker/htmlToMarkdownWorker.mjs",
    "/app/dist/file-parse-worker/pdfExportWorker.mjs",
    "/app/dist/file-parse-worker/headlessEditorWorker.mjs",
  ];
  for (const file of required) {
    if (!fs.existsSync(file)) throw new Error(`Missing runtime artifact: ${file}`);
  }
  for (const name of ["pg", "drizzle-orm/node-postgres", "@neondatabase/serverless"]) {
    require.resolve(name, { paths: ["/app"] });
  }
  console.log("Runtime artifacts and database dependencies are present.");
'

docker network create "$smoke_name" >/dev/null
docker run --detach --name "$postgres_name" --network "$smoke_name" \
  --memory 2g --cpus 1 --tmpfs /var/lib/postgresql/data:rw,size=2g \
  --env POSTGRES_DB=lobehub --env POSTGRES_PASSWORD=smoke-only-password \
  paradedb/paradedb:latest-pg17 >/dev/null
docker run --detach --name "$redis_name" --network "$smoke_name" \
  --memory 256m --cpus 1 redis:7-alpine >/dev/null

database_ready=false
for _ in $(seq 1 90); do
  # The bootstrap postmaster accepts Unix sockets before initialization finishes.
  # Only the final postmaster accepts TCP connections used by the application.
  if docker exec "$postgres_name" pg_isready --host 127.0.0.1 --username postgres --dbname lobehub >/dev/null 2>&1; then
    database_ready=true
    break
  fi
  sleep 2
done
test "$database_ready" = true
echo 'Database accepts TCP connections.'

# These credentials exist only for this disposable local test stack.
docker run --detach --name "$app_name" --network "$smoke_name" \
  --memory 3g --cpus 2 --publish 127.0.0.1::3210 \
  --env "DATABASE_URL=postgresql://postgres:smoke-only-password@$postgres_name:5432/lobehub" \
  --env "REDIS_URL=redis://$redis_name:6379" --env REDIS_TLS=0 \
  --env APP_URL=http://localhost:3210 \
  --env AUTH_SECRET=smoke-only-auth-secret-not-for-deployment \
  --env KEY_VAULTS_SECRET=MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY= \
  --env S3_ENDPOINT=http://object-storage-not-used:9000 \
  --env S3_BUCKET=smoke-only --env S3_ACCESS_KEY_ID=smoke-only \
  --env S3_SECRET_ACCESS_KEY=smoke-only --env S3_ENABLE_PATH_STYLE=1 \
  --env ENABLE_AGENT_GATEWAY=0 \
  "$image" >/dev/null

port="$(docker port "$app_name" 3210/tcp | head -1 | cut -d: -f2)"
test -n "$port"
app_url="http://127.0.0.1:$port"
echo "Waiting for application HTTP port $port."
app_ready=false
server_errors=0
for _ in $(seq 1 120); do
  if [ "$(docker inspect --format '{{.State.Running}}' "$app_name")" != true ]; then
    break
  fi
  status="$(curl --silent --output /dev/null --write-out '%{http_code}' --max-time 5 "$app_url/")" || status=000
  case "$status" in
    200|301|302|303|307|308) app_ready=true; break ;;
    5??) server_errors=$((server_errors + 1)) ;;
    *) server_errors=0 ;;
  esac
  if [ "$server_errors" -ge 5 ]; then
    echo "Application repeatedly returned HTTP $status." >&2
    exit 1
  fi
  sleep 2
done
test "$app_ready" = true
curl --fail --silent --show-error --max-time 15 "$app_url/api/auth/get-session" | \
  python3 -c 'import json,sys; session=json.load(sys.stdin); assert session is None or session == {}, session; print("Auth API responds to an anonymous session request.")'
docker logs "$app_name" 2>&1 | grep -F 'database migration pass.' >/dev/null
echo 'Fresh database migrations and HTTP startup checks passed.'
