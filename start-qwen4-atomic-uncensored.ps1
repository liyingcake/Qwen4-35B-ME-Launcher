<#
  Start Qwen4-35B-A3B AtomicChat Uncensored AD-IQ2_XS.
  The second GGUF shard is the SSD-backed PLE tensor and is opened through
  llama.cpp's lazy tensor path. The model's alignment/refusal behavior differs
  from the official Qwen release.
#>
param(
  [string]$ModelDir = '',
  [int]$Port = 8889,
  [int]$Context = 524288,
  [int]$Parallel = 2,
  [ValidateSet('k8v4', 'int8', 'fp16')]
  [string]$Kv = 'k8v4',
  [ValidateSet('off', 'low', 'high', 'xhigh')]
  [string]$ReasoningEffort = 'high'
)
$ErrorActionPreference = 'Stop'

. (Join-Path $PSScriptRoot 'runtime-paths.ps1')
if (-not $ModelDir) {
  $ModelDir = $QwenAtomicModelDir
}
$qwenExe = $QwenLlamaExe
$qwenCudaRuntime = $QwenCudaRuntime
$qwenRuntime = $QwenLlamaRuntime
$qwenModel = Join-Path $ModelDir 'Qwen4-35B-A3B-Uncensored-AD-IQ2_XS-00001-of-00002.gguf'
$qwenPle = Join-Path $ModelDir 'Qwen4-35B-A3B-Uncensored-AD-IQ2_XS-00002-of-00002.gguf'
$qwenMmproj = Join-Path $ModelDir 'mmproj-Qwen4-35B-A3B-BF16.gguf'

foreach ($qwenRequired in @($qwenExe, $qwenCudaRuntime, $qwenRuntime, $qwenModel, $qwenPle, $qwenMmproj)) {
  if (-not (Test-Path -LiteralPath $qwenRequired)) {
    throw "Missing required file: $qwenRequired"
  }
}

$qwenKvTypes = @{
  k8v4 = @('q8_0', 'q4_0')
  int8 = @('q8_0', 'q8_0')
  fp16 = @('f16', 'f16')
}
$qwenTypes = $qwenKvTypes[$Kv]

$env:PATH = $qwenCudaRuntime + ';' + $qwenRuntime + ';' + $env:PATH

$qwenArgs = @(
  '--model', $qwenModel,
  '--mmproj', $qwenMmproj,
  '--alias', 'Qwen4-35B-A3B-Atomic-Uncensored-IQ2_XS',
  '--host', '127.0.0.1',
  '--port', "$Port",
  '--parallel', "$Parallel",
  '--kv-unified',
  '--kv-unified-per-slot', "$Context",
  '--n-gpu-layers', '999',
  '--flash-attn', 'on',
  '--load-mode', 'mmap',
  '--lazy-mode', 'on',
  '--no-warmup',
  '--no-context-shift',
  '--jinja',
  '--metrics',
  '--slots',
  '--props',
  '--no-webui',
  '--reasoning-effort', $ReasoningEffort,
  '--cache-type-k', $qwenTypes[0],
  '--cache-type-v', $qwenTypes[1],
  '--temp', '0.35',
  '--top-p', '0.9',
  '--top-k', '20',
  '--min-p', '0.0',
  '--repeat-penalty', '1.0',
  '-ot', 'per_layer_token_embd=CPU',
  '--moe-cache-mib', '6144',
  '--no-mmproj-offload'
)

Write-Host ('Running: ' + $qwenExe + ' ' + ($qwenArgs -join ' ')) -ForegroundColor Cyan
& $qwenExe @qwenArgs
exit $LASTEXITCODE
