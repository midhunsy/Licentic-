#!/usr/bin/env bash
# Runs forever: a compressed mongodump every night at ~02:00 (container time), pruning old dumps.
# Restore: mongorestore --gzip --archive=/backups/<file> --drop -u ... --authenticationDatabase admin --host mongo
set -uo pipefail

RETENTION="${BACKUP_RETENTION_DAYS:-14}"

while true; do
  now=$(date +%s)
  next=$(date -d "tomorrow 02:00" +%s 2>/dev/null || echo $((now + 86400)))
  sleep $((next - now))

  file="/backups/licentic-$(date +%Y%m%d-%H%M).archive.gz"
  if mongodump --host "mongo:27017" -u "$MONGO_ROOT_USER" -p "$MONGO_ROOT_PASSWORD" \
       --authenticationDatabase admin --gzip --archive="$file"; then
    echo "$(date -Is) backup written: $file"
  else
    echo "$(date -Is) BACKUP FAILED" >&2
    rm -f "$file"
  fi
  find /backups -name 'licentic-*.archive.gz' -mtime +"$RETENTION" -delete
done
