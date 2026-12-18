param(
  [string]$Session = "my-session",
  [int]$LocalPort = 3000,
  [int]$RemotePort = 3000
)

$ErrorActionPreference = "Stop"
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
Set-Location $RepoRoot

$venvScripts = Join-Path $RepoRoot ".venv\Scripts"
if (Test-Path $venvScripts) {
  $env:Path = $venvScripts + ";" + $env:Path
}

$colab = Get-Command colab -ErrorAction SilentlyContinue
if (-not $colab) {
  throw "The 'colab' CLI is not installed or not on PATH. Install and authenticate it before running this preview."
}

$envFile = Join-Path $RepoRoot ".env.local"
if (-not (Test-Path $envFile)) {
  throw ".env.local is missing. Create it locally without committing secrets."
}

$previewEnv = Join-Path $env:TEMP "thoorigai-preview.env.local"
Copy-Item $envFile $previewEnv -Force
$previewUrl = "http://127.0.0.1:$LocalPort"
$previewText = Get-Content $previewEnv -Raw
$previewText = $previewText -replace '(?m)^NEXT_PUBLIC_VERIFY_BASE_URL=.*$', "NEXT_PUBLIC_VERIFY_BASE_URL=$previewUrl"
$previewText = $previewText -replace '(?m)^NEXT_PUBLIC_APP_URL=.*$', "NEXT_PUBLIC_APP_URL=$previewUrl"
Set-Content $previewEnv -Value $previewText -Encoding UTF8 -NoNewline

$archive = Join-Path $env:TEMP "thoorigai-colab-preview.tgz"
if (Test-Path $archive) {
  Remove-Item $archive -Force
}

$tar = Get-Command tar -ErrorAction SilentlyContinue
if (-not $tar) {
  throw "The Windows tar command is unavailable."
}

& $tar.Source "-czf" $archive "--exclude=.git" "--exclude=node_modules" "--exclude=.next" "--exclude=.venv" "--exclude=out" "--exclude=docs" "--exclude=coverage" "--exclude=test-results" "--exclude=playwright-report" "--exclude=blob-report" "."
if ($LASTEXITCODE -ne 0) {
  throw "Failed to archive the project."
}

$sshOptions = @(
  "-o", "ProxyCommand=colab ssh --proxy-mode -s $Session",
  "-o", "StrictHostKeyChecking=no",
  "-o", "UserKnownHostsFile=/dev/null"
)

& colab upload -s $Session $archive '/tmp/thoorigai-preview.tgz'
if ($LASTEXITCODE -ne 0) {
  throw "Failed to upload the project archive."
}

& colab upload -s $Session $previewEnv '/tmp/thoorigai.env.local'
if ($LASTEXITCODE -ne 0) {
  throw "Failed to upload .env.local."
}

$remote = @'
set -e
mkdir -p /opt/thoorigai-preview
rm -rf /opt/thoorigai-preview/*
tar -xzf /tmp/thoorigai-preview.tgz -C /opt/thoorigai-preview
cp /tmp/thoorigai.env.local /opt/thoorigai-preview/.env.local
cd /opt/thoorigai-preview

if ! command -v node >/dev/null 2>&1 || ! node -e 'process.exit(process.version.startsWith("v22.") ? 0 : 1)' 2>/dev/null; then
  if [ -s "$HOME/.nvm/nvm.sh" ]; then
    . "$HOME/.nvm/nvm.sh"
  else
    curl -fsSL https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
    . "$HOME/.nvm/nvm.sh"
  fi
  nvm install 22
  nvm use 22
fi

corepack enable
corepack prepare pnpm@12.3.4 --activate
pnpm install --frozen-lockfile
pnpm build

if [ -f /tmp/thoorigai-preview.pid ] && kill -0 "$(cat /tmp/thoorigai-preview.pid)" 2>/dev/null; then
  kill "$(cat /tmp/thoorigai-preview.pid)" || true
fi
nohup pnpm exec next start -H 127.0.0.1 -p __REMOTE_PORT__ >/tmp/thoorigai-preview.log 2>&1 &
echo $! >/tmp/thoorigai-preview.pid
for i in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:__REMOTE_PORT__/api/ready" >/dev/null 2>&1; then
    echo "READY http://127.0.0.1:__REMOTE_PORT__"
    exit 0
  fi
  sleep 1
done
echo "STARTED http://127.0.0.1:__REMOTE_PORT__ but /api/ready did not respond"
tail -n 30 /tmp/thoorigai-preview.log
exit 1
'@

$remote = $remote.Replace("__REMOTE_PORT__", $RemotePort.ToString())
& colab ssh -s $Session -- bash -lc $remote
if ($LASTEXITCODE -ne 0) {
  throw "Remote build or preview startup failed."
}

Write-Host "Opening SSH tunnel: local port $LocalPort -> runtime port $RemotePort"
Write-Host "Keep this terminal open, then visit http://127.0.0.1:$LocalPort"
& ssh @sshOptions "-N", "-L", "${LocalPort}:127.0.0.1:${RemotePort}", "root@colab-runtime"
