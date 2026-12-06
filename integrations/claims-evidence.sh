#!/usr/bin/env bash
# claims-evidence.sh — write claimkit verdicts into a gate evidence directory.
#
# Usage: claims-evidence.sh <evidence-dir> <repo> [scope]
#
# Always exits 0. An unproven claim is recorded, not treated as a gate failure:
# `claims.exit` carries the CLI's own exit code (1 when any claim is unproven),
# so a gate summary can report it without aborting the run.
set -uo pipefail

EVIDENCE_DIR="${1:?usage: claims-evidence.sh <evidence-dir> <repo> [scope]}"
REPO="${2:?usage: claims-evidence.sh <evidence-dir> <repo> [scope]}"
SCOPE="${3:-package}"

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CLI="${CLAIMKIT_CLI:-$HERE/../src/cli/verify.ts}"

mkdir -p "$EVIDENCE_DIR"

node "$CLI" --repo "$REPO" --scope "$SCOPE" --json \
  > "$EVIDENCE_DIR/claims.json" 2> "$EVIDENCE_DIR/claims.err"
STATUS=$?
echo "$STATUS" > "$EVIDENCE_DIR/claims.exit"

node "$CLI" --repo "$REPO" --scope "$SCOPE" \
  > "$EVIDENCE_DIR/claims.txt" 2>> "$EVIDENCE_DIR/claims.err" || true

exit 0
