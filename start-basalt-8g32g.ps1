<#
  Reuse the existing Basalt NVFP4 pack on an 8 GB VRAM / 32 GB RAM host.
  No additional weights are downloaded. Set the expert cache to 1024 blobs,
  keep the remaining experts in host RAM/SSD, stream KV through pinned RAM,
  and read the PLE table directly from the SSD.
#>
param(
  [int]$Port = 8889,
  [int]$Context = 131072,
  [int]$Parallel = 1,
  [string]$ExpertCache = 'auto',
  [int]$ResidentBudgetGiB = 18,
  [int]$VramReserveMiB = 768,
  [int]$RamReserveMiB = 4096
)
$ErrorActionPreference = 'Stop'

. (Join-Path $PSScriptRoot 'runtime-paths.ps1')

$basaltExe = $QwenBasaltExe
$basaltModel = $QwenBasaltModel
$basaltBin = Join-Path $QwenBasaltRoot 'current\bin'

foreach ($required in @($basaltExe, $basaltModel, $QwenCudaRuntime)) {
  if (-not (Test-Path -LiteralPath $required)) {
    throw "Missing required file: $required"
  }
}

$env:PATH = "$basaltBin;$QwenCudaRuntime;$env:PATH"
$basaltArgs = @(
  'serve',
  '--model', $basaltModel,
  '--alias', 'qwen4-35b-a3b-basalt-8g32g',
  '--host', '127.0.0.1',
  '--port', "$Port",
  '--max-running', "$Parallel",
  '--max-context', "$Context",
  '--kv', 'int8',
  '--kv-resident', '20480',
  '--expert-cache', $ExpertCache,
  '--resident-experts',
  '--resident-budget-gib', "$ResidentBudgetGiB",
  '--vram-reserve-mib', "$VramReserveMiB",
  '--ram-reserve-mib', "$RamReserveMiB",
  '--ple-io', 'direct',
  '--ple-inflight', '64',
  '--ple-row-cache', '262144',
  '--prompt-cache', '2',
  '--checkpoint-pool-mib', '1024',
  '--prefill-cpu-share', '0.7',
  '--stall-seconds', '180',
  '--vision', 'cpu',
  '--reasoning-effort', 'high',
  '--spec', '0',
  '--gpu', '0'
)

Write-Host ('Running: ' + $basaltExe + ' ' + ($basaltArgs -join ' ')) -ForegroundColor Cyan
& $basaltExe @basaltArgs
exit $LASTEXITCODE
