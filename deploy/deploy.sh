#!/usr/bin/env bash
# First install and every update of the Licentic stack, run on the Linux server:
#   cd Licentic-LMS && bash deploy/deploy.sh
# Safe to run again: it creates only what's missing, backs up the database before an update,
# checks backend/.env inside the new image (names only, never values), starts the stack and
# waits until every service is healthy.
set -euo pipefail

cd "$(dirname "$0")/.."

say() { printf '\n==> %s\n' "$*"; }
die() { printf '\nERROR: %s\n' "$*" >&2; exit 1; }

command -v docker >/dev/null || die "Docker is not installed (https://docs.docker.com/engine/install/)"
docker compose version >/dev/null 2>&1 || die "Docker Compose v2 is missing ('docker compose' must work)"

# 1. Configuration files
[ -f .env ] || die ".env is missing: cp .env.compose.example .env, then set MONGO_ROOT_PASSWORD"
grep -Eq '^MONGO_ROOT_PASSWORD=.{16,}' .env || die "set MONGO_ROOT_PASSWORD (16+ random characters) in .env"
[ -f backend/.env ] || die "backend/.env is missing: cp backend/.env.example backend/.env and fill it in"

# 2. Networks, replica-set keyfile, backup folder
for net in lms-network prod-network; do
  if ! docker network inspect "$net" >/dev/null 2>&1; then
    say "Creating network $net"
    docker network create "$net" >/dev/null
  fi
done
mkdir -p secrets backups
if [ ! -s secrets/mongo-keyfile ]; then
  command -v openssl >/dev/null || die "openssl is needed to create secrets/mongo-keyfile"
  say "Creating secrets/mongo-keyfile"
  (umask 077 && openssl rand -base64 756 > secrets/mongo-keyfile)
fi
chmod 400 secrets/mongo-keyfile

# 3. Build, then check the API configuration with the new image
say "Building images"
docker compose build
say "Checking backend/.env"
docker compose run --rm --no-deps -T lms-backend node src/scripts/check-env.mjs \
  || die "fix the FAIL lines above in backend/.env, then run this again"

# 4. Back up the database before changing anything (skipped on a first install)
if [ -n "$(docker compose ps -q --status running mongo-backup 2>/dev/null)" ]; then
  stamp=$(date +%Y%m%d-%H%M)
  say "Backing up the database to backups/pre-deploy-$stamp.archive.gz"
  docker compose exec -T mongo-backup sh -c \
    'mongodump --quiet --host mongo:27017 -u "$MONGO_ROOT_USER" -p "$MONGO_ROOT_PASSWORD" --authenticationDatabase admin --gzip --archive=/backups/pre-deploy-'"$stamp"'.archive.gz' \
    || die "backup failed; nothing was changed"
fi

# 5. Start or update
say "Starting the stack"
if ! docker compose up -d; then
  docker compose logs --tail 80 lms-backend mongo mongo-init || true
  die "the stack did not start (logs above)"
fi

# 6. Wait for every service to report healthy
say "Waiting for the services to become healthy (up to 5 minutes)"
deadline=$((SECONDS + 300))
services="mongo lms-backend lms-frontend lms-website"
if docker compose config --services | grep -x caddy >/dev/null; then services="$services caddy"; fi
for svc in $services; do
  while :; do
    id=$(docker compose ps -q "$svc")
    if [ -n "$id" ]; then
      status=$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$id")
    else
      status=missing
    fi
    case "$status" in
      healthy|running) echo "   $svc: $status"; break ;;
      unhealthy|exited|dead) docker compose logs --tail 60 "$svc"; die "$svc is $status (logs above)" ;;
    esac
    if [ "$SECONDS" -ge "$deadline" ]; then
      docker compose logs --tail 60 "$svc"
      die "$svc is still '$status' after 5 minutes (logs above)"
    fi
    sleep 5
  done
done

# 7. End to end: dashboard nginx -> API -> MongoDB
if docker compose exec -T lms-frontend wget -qO- http://127.0.0.1/api/health >/dev/null; then
  echo "   dashboard -> API -> database: ok"
else
  die "the dashboard cannot reach the API (docker compose logs lms-backend)"
fi

docker image prune -f >/dev/null || true
docker compose ps

cat <<'EOF'

Deployed.
  Logs:        docker compose logs -f lms-backend
  First install only, create the platform admin (prints a one-time password):
    docker compose exec lms-backend node src/scripts/create-user.mjs --role admin --email you@licentic.org --name "Platform Admin"
  Update later: get the new code (git pull), then run  bash deploy/deploy.sh  again.
EOF
