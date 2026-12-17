<#
  Restart only the Qwen4 WebUI manager and open it in the default browser.
  The loaded model backend on port 18889 is left running when possible.
#>
param(
  [int]$Port = 8890,
  [switch]$NoBrowser,
  [switch]$ValidateOnly
)
$ErrorActionPreference = 'Stop'

$qwenRoot = Split-Path -Parent $PSScriptRoot
$serverJs = Join-Path $qwenRoot 'webui\server.js'
$startWebui = Join-Path $qwenRoot 'webui\start-webui.ps1'
$logDir = Join-Path $qwenRoot 'webui\logs'
$baseUrl = "http://127.0.0.1:$Port"
$statusUrl = "$baseUrl/api/status"

function Resolve-Node {
  $found = Get-Command node -ErrorAction SilentlyContinue
  if ($found) { return $found.Source }
  $candidates = @(
    (Join-Path $env:LOCALAPPDATA 'Programs\nodejs\node.exe'),
    (Join-Path $env:ProgramFiles 'nodejs\node.exe'),
    (Join-Path ${env:ProgramFiles(x86)} 'nodejs\node.exe'),
    'C:\nodejs\node.exe'
  )
  foreach ($candidate in $candidates) {
    if ($candidate -and (Test-Path -LiteralPath $candidate)) {
      $env:PATH = (Split-Path -Parent $candidate) + ';' + $env:PATH
      return $candidate
    }
  }
  return $null
}

$nodeExe = Resolve-Node
if (-not $nodeExe) {
  throw 'Node.js is not installed. Install Node.js 24 x64, then run this launcher again.'
}

foreach ($required in @($serverJs, $startWebui, $nodeExe)) {
  if (-not (Test-Path -LiteralPath $required)) {
    throw "Missing required file: $required"
  }
}

if ($ValidateOnly) {
  Write-Host "Qwen4-35B-ME-Launcher prerequisites: OK" -ForegroundColor Green
  Write-Host "Node: $nodeExe"
  Write-Host "WebUI: $serverJs"
  Write-Host "URL: $baseUrl/"
  exit 0
}

New-Item -ItemType Directory -Path $logDir -Force | Out-Null

$priorStatus = $null
try {
  $priorStatus = Invoke-RestMethod -Uri $statusUrl -TimeoutSec 3
} catch {}

$priorConfig = $priorStatus.config
if (-not $priorConfig) {
  $stateFile = Join-Path $qwenRoot 'webui\state.json'
  if (Test-Path -LiteralPath $stateFile) {
    try { $priorConfig = Get-Content -LiteralPath $stateFile -Raw | ConvertFrom-Json } catch {}
  }
}
$managerProcs = Get-CimInstance Win32_Process |
  Where-Object {
    $_.Name -eq 'node.exe' -and
    $_.CommandLine -and
    $_.CommandLine.IndexOf($serverJs, [StringComparison]::OrdinalIgnoreCase) -ge 0
  }

foreach ($managerProc in $managerProcs) {
  Write-Host "Stopping old WebUI manager PID $($managerProc.ProcessId)..."
  Stop-Process -Id $managerProc.ProcessId -Force -ErrorAction Stop
}

if ($managerProcs) {
  Start-Sleep -Milliseconds 700
}

$stamp = Get-Date -Format 'yyyy-MM-ddTHH-mm-ss'
$stdout = Join-Path $logDir "control-launch-$stamp.out.log"
$stderr = Join-Path $logDir "control-launch-$stamp.err.log"
$launcherArgs = @(
  '-NoProfile',
  '-ExecutionPolicy', 'Bypass',
  '-File', $startWebui,
  '-Port', "$Port"
)

Write-Host "Starting Qwen4-35B-ME-Launcher on $baseUrl ..."
$launcher = Start-Process `
  -FilePath 'powershell.exe' `
  -ArgumentList $launcherArgs `
  -WorkingDirectory $qwenRoot `
  -RedirectStandardOutput $stdout `
  -RedirectStandardError $stderr `
  -WindowStyle Hidden `
  -PassThru

$ready = $false
for ($i = 0; $i -lt 80; $i++) {
  Start-Sleep -Milliseconds 250
  if ($launcher.HasExited) {
    break
  }
  try {
    $state = Invoke-RestMethod -Uri $statusUrl -TimeoutSec 2
    if ($state.manager -and $state.models) {
      $ready = $true
      break
    }
  } catch {}
}

if (-not $ready) {
  Write-Host 'WebUI startup failed.' -ForegroundColor Red
  if (Test-Path -LiteralPath $stderr) {
    Get-Content -LiteralPath $stderr -Tail 40
  }
  throw 'Qwen4-35B-ME-Launcher did not become ready'
}

if (-not $state.provider.online -and $priorConfig) {
  Write-Host 'Restoring the previously selected model backend...'
  $body = $priorConfig | ConvertTo-Json -Depth 8 -Compress
  Invoke-RestMethod `
    -Uri "$baseUrl/api/start" `
    -Method Post `
    -ContentType 'application/json' `
    -Body $body `
    -TimeoutSec 180 | Out-Null

  for ($i = 0; $i -lt 240; $i++) {
    Start-Sleep -Milliseconds 500
    try {
      $state = Invoke-RestMethod -Uri $statusUrl -TimeoutSec 3
      if ($state.provider.online) {
        break
      }
    } catch {}
  }
}

if (-not $NoBrowser) {
  Start-Process "$baseUrl/"
}

Write-Host "Qwen4-35B-ME-Launcher ready: $baseUrl/" -ForegroundColor Green
Write-Host "Provider: $baseUrl/v1"
exit 0
