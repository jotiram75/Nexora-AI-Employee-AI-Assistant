#!/usr/bin/env bash
set -euo pipefail

# Verified restore from an age-encrypted PostgreSQL custom dump
# Required env:
#   BACKUP_FILE         - path to *.dump.age
#   AGE_SECRET_KEY_FILE - path to age identity key file
#   TARGET_DATABASE_URL - target PostgreSQL URI
#   CONFIRM_RESTORE     - must equal "yes" to proceed

: "${BACKUP_FILE:?Set BACKUP_FILE}"
: "${AGE_SECRET_KEY_FILE:?Set AGE_SECRET_KEY_FILE}"
: "${TARGET_DATABASE_URL:?Set TARGET_DATABASE_URL}"

if [[ "${CONFIRM_RESTORE:-}" != "yes" ]]; then
  echo "Refusing to restore without CONFIRM_RESTORE=yes" >&2
  exit 1
fi

if [[ -f "${BACKUP_FILE}.sha256" ]]; then
  echo "[1/3] Verifying SHA-256 checksum..."
  sha256sum -c "${BACKUP_FILE}.sha256"
fi

echo "[2/3] Verifying backup table-of-contents..."
age -d -i "${AGE_SECRET_KEY_FILE}" "${BACKUP_FILE}" | pg_restore --list >/dev/null

echo "[3/3] Restoring into target database..."
age -d -i "${AGE_SECRET_KEY_FILE}" "${BACKUP_FILE}" | pg_restore \
  --clean --if-exists --no-owner --no-acl \
  --dbname="${TARGET_DATABASE_URL}"

echo "Verified restore completed successfully."
