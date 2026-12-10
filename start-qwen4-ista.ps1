<#
  Start Qwen4-35B-A3B with the ISTA-DASLab GSQ-RCO IQ3_XXS weights.
  The large BF16 n-gram table is supplied as a separate --ple shard.
#>
param(
  [string]$ModelDir = '',
  [int]$Port = 8889,
  [int]$Context = 32768,
  [int]$Parallel = 1,
  [ValidateSet('off', 'low', 'high', 'xhigh')]
  [string]$ReasoningEffort = 'high',
  [string[]]$LoraPaths = @(),
  [switch]$MmprojCpu
)
$ErrorActionPreference = 'Stop'

. (Join-Path $PSScriptRoot 'runtime-paths.ps1')
if (-not $ModelDir) {
  $ModelDir = $QwenIstaModelDir
}
$qwenExe = $QwenLlamaExe
$qwenCudaRuntime = $QwenCudaRuntime
$qwenRuntime = $QwenLlamaRuntime
$qwenModel = Join-Path $ModelDir 'Qwen4-35B-A3B-GSQ-RCO-IQ3_XXS-00001-of-00002.gguf'
$qwenNgram = Join-Path $ModelDir 'Qwen4-35B-A3B-ngram-BF16.gguf'
$qwenMmproj = Join-Path $ModelDir 'mmproj-Qwen4-35B-A3B-BF16.gguf'

foreach ($qwenRequired in @($qwenExe, $qwenCudaRuntime, $qwenRuntime, $qwenModel, $qwenNgram, $qwenMmproj)) {
  if (-not (Test-Path -LiteralPath $qwenRequired)) {
    throw "Missing required file: $qwenRequired"
  }
}

$env:PATH = $qwenCudaRuntime + ';' + $qwenRuntime + ';' + $env:PATH

$qwenArgs = @(
  '--model', $qwenModel,
  '--ple', $qwenNgram,
  '--mmproj', $qwenMmproj,
  '--alias', 'Qwen4-35B-A3B-ISTA-IQ3_XXS',
  '--host', '127.0.0.1',
  '--port', "$Port",
  '--ctx-size', "$Context",
  '--n-gpu-layers', '999',
  '--parallel', "$Parallel",
  '--flash-attn', 'on',
  '--load-mode', 'mmap',
  '--no-context-shift',
  '--jinja',
  '--metrics',
  '--reasoning-effort', $ReasoningEffort,
  '--spec-type', 'draft-mtp',
  '--spec-draft-n-max', '3'
)

if ($MmprojCpu) {
  $qwenArgs += '--no-mmproj-offload'
}

$qwenLoraList = @(
  $LoraPaths |
    ForEach-Object { $_ -split ',' } |
    Where-Object { -not [string]::IsNullOrWhiteSpace($_) }
)

foreach ($qwenLora in $qwenLoraList) {
  if (-not (Test-Path -LiteralPath $qwenLora)) {
    throw "Missing LoRA file: $qwenLora"
  }
}

if ($qwenLoraList.Count -gt 0) {
  $qwenArgs += @('--lora', ($qwenLoraList -join ','))
}

Write-Host ('Running: ' + $qwenExe + ' ' + ($qwenArgs -join ' ')) -ForegroundColor Cyan
& $qwenExe @qwenArgs
exit $LASTEXITCODE
