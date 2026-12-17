# Shared path resolution for the Qwen4 launcher scripts.
# Keep the directory layout intact and the scripts follow the AI root, drive letter,
# or parent folder. Environment variables override any discovered location.

$script:QwenRoot = Split-Path -Parent $PSScriptRoot
$script:ModelsRoot = Split-Path -Parent $QwenRoot
$script:AiRoot = if ($env:QWEN_AI_ROOT) {
  [IO.Path]::GetFullPath($env:QWEN_AI_ROOT)
} elseif ((Split-Path -Leaf $ModelsRoot) -ieq 'Models') {
  Split-Path -Parent $ModelsRoot
} else {
  Split-Path -Parent $ModelsRoot
}

$script:QwenStrataRoot = if ($env:STRATA_ROOT) {
  [IO.Path]::GetFullPath($env:STRATA_ROOT)
} else {
  [IO.Path]::Combine($AiRoot, 'Strata')
}
$script:QwenBasaltRoot = if ($env:BASALT_ROOT) {
  [IO.Path]::GetFullPath($env:BASALT_ROOT)
} else {
  [IO.Path]::Combine($AiRoot, 'Basalt')
}
$script:QwenLlamaRuntime = if ($env:QWEN_LLAMA_RUNTIME_DIR) {
  [IO.Path]::GetFullPath($env:QWEN_LLAMA_RUNTIME_DIR)
} elseif ($env:LLAMA_RUNTIME_DIR) {
  [IO.Path]::GetFullPath($env:LLAMA_RUNTIME_DIR)
} else {
  [IO.Path]::Combine($AiRoot, 'Unsloth', 'llama.cpp', 'build', 'bin', 'Release')
}
$script:QwenCudaRuntime = if ($env:QWEN_CUDA_RUNTIME_DIR) {
  [IO.Path]::GetFullPath($env:QWEN_CUDA_RUNTIME_DIR)
} elseif ($env:CUDA_RUNTIME_DIR) {
  [IO.Path]::GetFullPath($env:CUDA_RUNTIME_DIR)
} else {
  [IO.Path]::Combine($AiRoot, 'Unsloth', 'studio', 'unsloth_studio', 'Lib', 'site-packages', 'torch', 'lib')
}
$script:QwenLlamaExe = if ($env:QWEN_LLAMA_SERVER_EXE) {
  [IO.Path]::GetFullPath($env:QWEN_LLAMA_SERVER_EXE)
} elseif ($env:LLAMA_SERVER_EXE) {
  [IO.Path]::GetFullPath($env:LLAMA_SERVER_EXE)
} else {
  [IO.Path]::Combine($QwenLlamaRuntime, 'llama-server.exe')
}
$script:QwenIstaModelDir = if ($env:QWEN_ISTA_MODEL_DIR) {
  [IO.Path]::GetFullPath($env:QWEN_ISTA_MODEL_DIR)
} else {
  [IO.Path]::Combine($QwenRoot, 'ISTA-DASLab--Qwen4-35B-A3B-GSQ-RCO-GGUF')
}
$script:QwenAtomicModelDir = if ($env:QWEN_ATOMIC_MODEL_DIR) {
  [IO.Path]::GetFullPath($env:QWEN_ATOMIC_MODEL_DIR)
} else {
  [IO.Path]::Combine($QwenRoot, 'AtomicChat--Qwen4-35B-A3B-Uncensored-GGUF')
}
$script:QwenBasaltExe = if ($env:BASALT_EXE) {
  [IO.Path]::GetFullPath($env:BASALT_EXE)
} else {
  [IO.Path]::Combine($QwenBasaltRoot, 'current', 'bin', 'basalt.exe')
}
$script:QwenBasaltModel = if ($env:BASALT_MODEL) {
  [IO.Path]::GetFullPath($env:BASALT_MODEL)
} else {
  [IO.Path]::Combine($QwenBasaltRoot, 'models', 'Qwen4-35B-A3B-NVFP4.basalt')
}

# Apply WebUI path overrides to standalone scripts; environment variables still win.
$settingsPath = Join-Path $QwenRoot 'webui\settings.json'
if (Test-Path -LiteralPath $settingsPath) {
  try {
    $savedSettings = Get-Content -LiteralPath $settingsPath -Raw | ConvertFrom-Json
    $savedPaths = $savedSettings.weightPaths
    if (-not $env:QWEN_ISTA_MODEL_DIR -and $savedPaths.istaIq3Dir) {
      $script:QwenIstaModelDir = [IO.Path]::GetFullPath($savedPaths.istaIq3Dir)
    }
    if (-not $env:QWEN_ATOMIC_MODEL_DIR -and $savedPaths.atomicDir) {
      $script:QwenAtomicModelDir = [IO.Path]::GetFullPath($savedPaths.atomicDir)
    }
    if (-not $env:BASALT_MODEL -and $savedPaths.basaltModel) {
      $script:QwenBasaltModel = [IO.Path]::GetFullPath($savedPaths.basaltModel)
    }
  } catch {}
}
