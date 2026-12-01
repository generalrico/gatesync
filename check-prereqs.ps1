# Read-only checks. This script does not install software or require admin access.
$ErrorActionPreference = 'Stop'
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host '[FAIL] Node.js is not on PATH. Install a supported Node version, then reopen your terminal.'
  exit 1
}
node -e "const [a,b]=process.versions.node.split('.').map(Number); process.exit((a===22&&b>=12)||a===24||a>=26?0:1)"
if ($LASTEXITCODE -ne 0) { Write-Host '[FAIL] Use Node 22.12+, 24, or 26+.'; exit 1 }
Write-Host "[PASS] Node $(node -v)"
if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) { Write-Host '[FAIL] npm.cmd not found.'; exit 1 }
Write-Host "[PASS] npm $(npm.cmd -v)"
Write-Host 'Ready. Run npm.cmd ci, then npm.cmd run dev.'
