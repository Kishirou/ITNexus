#!/usr/bin/env bash
# ITNexus nightly database backup. Installed as /usr/local/sbin/itnexus-backup and run by itnexus-backup.timer (03:00), or by hand:
#   sudo systemctl start itnexus-backup
# Keeps the last 14 days in /opt/itnexus/backups. Restore: zcat FILE.sql.gz | sudo mysql itnexus
set -euo pipefail

ENV_FILE=${ITNEXUS_ENV:-/etc/itnexus.env}
DIR=${ITNEXUS_BACKUP_DIR:-/opt/itnexus/backups}
KEEP_DAYS=${ITNEXUS_BACKUP_DAYS:-14}

[[ -r "$ENV_FILE" ]] || { echo "Cannot read $ENV_FILE" >&2; exit 1; }
set -a; . "$ENV_FILE"; set +a
mkdir -p "$DIR"

# The password goes through a private options file, never the command line (other users can see process arguments).
TMP_OUT=""
OPTS=$(mktemp); chmod 600 "$OPTS"
trap 'rm -f "$OPTS" "$TMP_OUT"' EXIT
# Quoted, with \ and " escaped: in an option file an unquoted # starts a comment.
q() { local v=${1//\\/\\\\}; printf '"%s"' "${v//\"/\\\"}"; }
printf '[client]\nuser=%s\npassword=%s\nhost=%s\nport=%s\n' "$(q "$DB_USER")" "$(q "$DB_PASSWORD")" "${DB_HOST:-127.0.0.1}" "${DB_PORT:-3306}" > "$OPTS"

OUT="$DIR/itnexus-$(date +%F).sql.gz"
TMP_OUT="$OUT.part"
umask 077
mysqldump --defaults-extra-file="$OPTS" --single-transaction --no-tablespaces --routines "$DB_NAME" | gzip > "$TMP_OUT"
mv "$TMP_OUT" "$OUT"
id itnexus >/dev/null 2>&1 && chown itnexus:itnexus "$OUT" || true

find "$DIR" -maxdepth 1 -name 'itnexus-*.sql.gz' -mtime +"$((KEEP_DAYS - 1))" -delete
echo "Backup written: $OUT ($(du -h "$OUT" | cut -f1))"
