#!/usr/bin/env bash
set -euo pipefail

# Encrypted PostgreSQL backup with age + SHA-256 checksum + retention + restore verification
# Required env:
#   DATABASE_URL      - PostgreSQL connection URI (e.g., Neon or local)
#   AGE_PUBLIC_KEY    - age recipient public key (age1...)
# Optional env:
#   BACKUP_DIR        - target directory (default: ./backups)
#   BACKUP_RETENTION_DAYS - retention window in days (default: 14)
#   AGE_SECRET_KEY_FILE   - optional path to age secret key for automated restore verification

: "${DATABASE_URL:?Set DATABASE_URL}"
: "${AGE_PUBLIC_KEY:?Set AGE_PUBLIC_KEY}"

BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BASENAME="nexora_ai_${TIMESTAMP}.dump"
TMP_DUMP="$(mktemp "/tmp/${BASENAME}.XXXXXX")"
OUT_FILE="${BACKUP_DIR}/${BASENAME}.age"

cleanup() {
  rm -f "${TMP_DUMP}"
}
trap cleanup EXIT

mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"

echo "[1/4] Dumping PostgreSQL database..."
pg_dump --format=custom --no-owner --no-acl "${DATABASE_URL}" -f "${TMP_DUMP}"

echo "[2/4] Encrypting backup with age..."
age -r "${AGE_PUBLIC_KEY}" -o "${OUT_FILE}" "${TMP_DUMP}"
chmod 600 "${OUT_FILE}"
sha256sum "${OUT_FILE}" > "${OUT_FILE}.sha256"

echo "[3/4] Verifying encrypted backup integrity..."
sha256sum -c "${OUT_FILE}.sha256"
if [[ -n "${AGE_SECRET_KEY_FILE:-}" && -f "${AGE_SECRET_KEY_FILE}" ]]; then
  age -d -i "${AGE_SECRET_KEY_FILE}" "${OUT_FILE}" | pg_restore --list >/dev/null
  echo "Restore TOC verification succeeded."
else
  echo "AGE_SECRET_KEY_FILE not provided; verified ciphertext checksum (TOC check skipped)."
fi

echo "[4/4] Pruning backups older than ${RETENTION_DAYS} days..."
find "${BACKUP_DIR}" -maxdepth 1 -type f \( -name "*.dump.age" -o -name "*.dump.age.sha256" \) -mtime "+${RETENTION_DAYS}" -delete

echo "Encrypted backup complete: ${OUT_FILE}"
