param(
  [string]$OutputDir = '',
  [switch]$IncludeRuntimeArchives
)
$ErrorActionPreference = 'Stop'

$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
if (-not $OutputDir) {
  $OutputDir = Join-Path $root 'dist'
}
New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null

$version = (Get-Content -LiteralPath (Join-Path $root 'VERSION') -Raw).Trim()
if (-not $version) { throw 'VERSION is empty' }
$commit = (git -C $root rev-parse --short HEAD).Trim()
$dirty = git -C $root status --porcelain
if ($dirty) {
  throw 'Working tree is not clean. Commit changes before building a release.'
}

$weightPattern = '\.(gguf|strata|basalt|safetensors|bin)$'
$tracked = git -C $root ls-tree -r --name-only HEAD
$weightFiles = @($tracked | Where-Object { $_ -match $weightPattern })
if ($weightFiles.Count) {
  throw "Weight files are tracked: $($weightFiles -join ', ')"
}

$sourceZip = Join-Path $OutputDir "Qwen4-Control-$version.zip"
if (Test-Path -LiteralPath $sourceZip) {
  Remove-Item -LiteralPath $sourceZip -Force
}
git -C $root archive `
  --format=zip `
  --prefix="Qwen4-Control-$version/" `
  --output=$sourceZip `
  HEAD

function Write-HashSidecar([string]$FilePath) {
  $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $FilePath).Hash.ToLowerInvariant()
  $name = Split-Path -Leaf $FilePath
  $line = "$hash  $name"
  Set-Content -LiteralPath "$FilePath.sha256.txt" -Value $line -Encoding ascii
  return $hash
}

$sourceHash = Write-HashSidecar $sourceZip
$artifacts = @(
  [ordered]@{
    file = Split-Path -Leaf $sourceZip
    bytes = (Get-Item -LiteralPath $sourceZip).Length
    sha256 = $sourceHash
  }
)

if ($IncludeRuntimeArchives) {
  $qwenParent = Split-Path -Parent $root
  $aiRoot = if ((Split-Path -Leaf $qwenParent) -ieq 'Models') {
    Split-Path -Parent $qwenParent
  } else {
    $qwenParent
  }
  $runtimeEntries = @(
    [pscustomobject]@{
      Source = Join-Path $aiRoot 'Strata\setup\strata-control-0.1.78-windows-x86_64.zip'
      Destination = 'strata-control-0.1.78-windows-x86_64.zip'
    },
    [pscustomobject]@{
      Source = Join-Path $aiRoot 'Strata\setup\engine-parallel.tar.gz'
      Destination = 'strata-q4-lite-0.1.77-windows-x86_64-cuda-cuda13.tar.gz'
    },
    [pscustomobject]@{
      Source = Join-Path $aiRoot 'Basalt\setup\basalt-v0.7.2-windows-x64.zip'
      Destination = 'basalt-v0.7.2-windows-x64.zip'
    },
    [pscustomobject]@{
      Source = Join-Path $aiRoot 'Unsloth\setup\llama-b13019-bin-win-cuda-13.5-x64.zip'
      Destination = 'llama-b13019-bin-win-cuda-13.5-x64.zip'
    },
    [pscustomobject]@{
      Source = Join-Path $aiRoot 'Unsloth\setup\cudart-llama-bin-win-cuda-13.5-x64.zip'
      Destination = 'cudart-llama-bin-win-cuda-13.5-x64.zip'
    }
  ) | Where-Object { Test-Path -LiteralPath $_.Source }

  if (-not $runtimeEntries.Count) {
    throw 'No runtime archives were found to package.'
  }

  $staging = Join-Path $env:TEMP ("qwen-runtime-cache-" + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $staging -Force | Out-Null
  $hashLines = @()
  foreach ($entry in $runtimeEntries) {
    $destination = Join-Path $staging $entry.Destination
    Copy-Item -LiteralPath $entry.Source -Destination $destination -Force
    $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $destination).Hash.ToLowerInvariant()
    $hashLines += "$hash  $($entry.Destination)"
  }
  Set-Content -LiteralPath (Join-Path $staging 'SHA256SUMS.txt') -Value $hashLines -Encoding ascii
  Set-Content -LiteralPath (Join-Path $staging 'README.txt') -Encoding utf8 -Value @'
Qwen4 Control runtime cache

This archive contains runtime installers only. It contains no model weights.
See QUICK-BUILD.md and RELEASE.md in the Qwen4 Control source archive for
installation order, official URLs and model links.

The Strata engine cache is normalized to:
strata-q4-lite-0.1.77-windows-x86_64-cuda-cuda13.tar.gz
'@

  $runtimeZip = Join-Path $OutputDir "Qwen4-Control-$version-runtime-cache.zip"
  if (Test-Path -LiteralPath $runtimeZip) {
    Remove-Item -LiteralPath $runtimeZip -Force
  }
  Compress-Archive -Path (Join-Path $staging '*') -DestinationPath $runtimeZip -CompressionLevel Optimal
  $runtimeHash = Write-HashSidecar $runtimeZip
  $artifacts += [ordered]@{
    file = Split-Path -Leaf $runtimeZip
    bytes = (Get-Item -LiteralPath $runtimeZip).Length
    sha256 = $runtimeHash
  }
}

$manifest = [ordered]@{
  name = 'Qwen4 Control'
  version = $version
  gitCommit = $commit
  createdAt = (Get-Date).ToUniversalTime().ToString('o')
  sourceArchive = [ordered]@{
    file = Split-Path -Leaf $sourceZip
    bytes = (Get-Item -LiteralPath $sourceZip).Length
    sha256 = $sourceHash
  }
  runtimeArchivesIncluded = [bool]$IncludeRuntimeArchives
  modelWeightsIncluded = $false
  artifacts = $artifacts
}
$manifestPath = Join-Path $OutputDir 'release-manifest.json'
$manifest | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $manifestPath -Encoding utf8

Write-Host "Release built: $sourceZip" -ForegroundColor Green
Write-Host "Manifest: $manifestPath"
if ($IncludeRuntimeArchives) {
  Write-Host "Runtime cache: $(Join-Path $OutputDir "Qwen4-Control-$version-runtime-cache.zip")"
}
