#!/usr/bin/env bash
set -eu
if ! command -v node >/dev/null 2>&1; then
  echo '[FAIL] Node.js not found. Install a supported version and reopen the terminal.'
  exit 1
fi
if ! node -e "const [a,b]=process.versions.node.split('.').map(Number); process.exit((a===22&&b>=12)||a===24||a>=26?0:1)"; then
  echo '[FAIL] Use Node 22.12+, 24, or 26+.'
  exit 1
fi
echo "[PASS] Node $(node -v)"
command -v npm >/dev/null 2>&1 || { echo '[FAIL] npm not found.'; exit 1; }
echo "[PASS] npm $(npm -v)"
echo 'Ready. Run npm ci, then npm run dev.'
