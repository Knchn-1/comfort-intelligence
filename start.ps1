# Comfort Intelligence — One-Click Launcher
# Run from the repo root: .\start.ps1

$ErrorActionPreference = "Stop"
$Root    = Split-Path -Parent $MyInvocation.MyCommand.Definition
$Backend = Join-Path $Root "backend"
$Frontend= Join-Path $Root "frontend"

function Write-Step($msg) {
    Write-Host "`n==> $msg" -ForegroundColor Cyan
}

# ─────────────────────────────────────────────
# 1. Backend — Python environment
# ─────────────────────────────────────────────
Write-Step "Setting up Python virtual environment…"
Set-Location $Backend

if (-not (Test-Path "venv")) {
    python -m venv venv
}

$pip  = Join-Path $Backend "venv\Scripts\pip.exe"
$python = Join-Path $Backend "venv\Scripts\python.exe"

Write-Step "Installing Python dependencies…"
& $pip install -q -r requirements.txt

# ─────────────────────────────────────────────
# 2. Create .env if missing
# ─────────────────────────────────────────────
if (-not (Test-Path (Join-Path $Backend ".env"))) {
    Write-Step "Creating .env from .env.example…"
    Copy-Item (Join-Path $Backend ".env.example") (Join-Path $Backend ".env")
    # Write the Groq key
    $envContent = Get-Content (Join-Path $Backend ".env")
    $envContent = $envContent -replace "gsk_your_key_here", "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"
    Set-Content (Join-Path $Backend ".env") $envContent
    Write-Host "  .env created with Groq API key." -ForegroundColor Green
}

# ─────────────────────────────────────────────
# 3. Train models (if artifacts missing)
# ─────────────────────────────────────────────
$artifactsDir = Join-Path $Backend "artifacts"
$comfortModel = Join-Path $artifactsDir "comfort_model.pkl"
$rlAgent      = Join-Path $artifactsDir "rl_agent\ppo_hvac.zip"

if (-not (Test-Path $comfortModel)) {
    Write-Step "Training LightGBM comfort model (this takes ~2 min)…"
    & $python (Join-Path $Backend "train\train_comfort.py")
    Write-Host "  Comfort model trained." -ForegroundColor Green
} else {
    Write-Host "`n==> Comfort model already exists — skipping training." -ForegroundColor DarkGray
}

if (-not (Test-Path $rlAgent)) {
    Write-Step "Training PPO RL agent - takes 5 to 10 min on CPU..."
    & $python (Join-Path $Backend "train\train_rl.py")
    Write-Host "  PPO agent trained." -ForegroundColor Green
} else {
    Write-Host "==> PPO agent already exists — skipping training." -ForegroundColor DarkGray
}

# ─────────────────────────────────────────────
# 4. Start FastAPI backend
# ─────────────────────────────────────────────
Write-Step "Starting FastAPI backend on http://localhost:8000…"
$uvicorn = Join-Path $Backend "venv\Scripts\uvicorn.exe"
$backendJob = Start-Process -FilePath $uvicorn `
    -ArgumentList "main:app --host 0.0.0.0 --port 8000 --reload" `
    -WorkingDirectory $Backend `
    -PassThru -NoNewWindow

Start-Sleep -Seconds 3
Write-Host "  Backend PID: $($backendJob.Id)" -ForegroundColor Green

# ─────────────────────────────────────────────
# 5. Frontend — npm install + dev server
# ─────────────────────────────────────────────
Write-Step "Installing frontend dependencies…"
Set-Location $Frontend

if (-not (Test-Path "node_modules")) {
    npm install --silent
}

Write-Step "Starting Vite dev server on http://localhost:5173…"
$frontendJob = Start-Process -FilePath "cmd.exe" `
    -ArgumentList "/c npm run dev" `
    -WorkingDirectory $Frontend `
    -PassThru -NoNewWindow

Start-Sleep -Seconds 4

# ─────────────────────────────────────────────
# 6. Open browser
# ─────────────────────────────────────────────
Write-Step "Opening dashboard…"
Start-Process "http://localhost:5173"

Write-Host @"

╔══════════════════════════════════════════════════════╗
║        Comfort Intelligence is running!              ║
║                                                      ║
║  Dashboard  → http://localhost:5173                  ║
║  API Docs   → http://localhost:8000/docs             ║
║                                                      ║
║  Press Ctrl+C to stop both servers.                  ║
╚══════════════════════════════════════════════════════╝
"@ -ForegroundColor Cyan

# Keep alive
try {
    Wait-Process -Id $backendJob.Id
} finally {
    Stop-Process -Id $frontendJob.Id -ErrorAction SilentlyContinue
    Stop-Process -Id $backendJob.Id  -ErrorAction SilentlyContinue
}
