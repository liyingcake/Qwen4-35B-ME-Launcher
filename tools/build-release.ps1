param(
  [string]$OutputDir = ''
)
$ErrorActionPreference = 'Stop'

$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
if (-not $OutputDir) {
  $OutputDir = Join-Path $root 'dist'
}
New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null

$version = (Get-Content -LiteralPath (Join-Path $root 'config\VERSION') -Raw).Trim()
if (-not $version) { throw 'VERSION is empty' }
$commit = (git -C $root rev-parse --short HEAD).Trim()
$dirty = git -C $root status --porcelain
if ($dirty) {
  throw 'Working tree is not clean. Commit changes before building a release.'
}

$weightPattern = '\.(gguf|strata|basalt|safetensors|bin|pid|log|key|pem)$'
$tracked = git -C $root ls-tree -r --name-only HEAD
$weightFiles = @($tracked | Where-Object { $_ -match $weightPattern })
if ($weightFiles.Count) {
  throw "Runtime artifacts or secrets are tracked: $($weightFiles -join ', ')"
}

$privatePattern = '(^|/)(\.env($|\.)|data/(config|usage)|secrets?/|webui/(settings|state)\.json$|WEIGHT-ORDER\.txt$|.*\.prev$)'
$privateFiles = @($tracked | Where-Object { $_ -match $privatePattern })
if ($privateFiles.Count) {
  throw "Private or mutable files are tracked: $($privateFiles -join ', ')"
}

$sourceZip = Join-Path $OutputDir "Qwen4-35B-ME-Launcher-$version.zip"
if (Test-Path -LiteralPath $sourceZip) {
  Remove-Item -LiteralPath $sourceZip -Force
}
git -C $root archive `
  --format=zip `
  --prefix="Qwen4-35B-ME-Launcher-$version/" `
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

$manifest = [ordered]@{
  name = 'Qwen4-35B-ME-Launcher'
  version = $version
  gitCommit = $commit
  createdAt = (Get-Date).ToUniversalTime().ToString('o')
  sourceArchive = [ordered]@{
    file = Split-Path -Leaf $sourceZip
    bytes = (Get-Item -LiteralPath $sourceZip).Length
    sha256 = $sourceHash
  }
  runtimeArchivesIncluded = $false
  modelWeightsIncluded = $false
  artifacts = $artifacts
}
$manifestPath = Join-Path $OutputDir 'release-manifest.json'
$manifest | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $manifestPath -Encoding utf8

Write-Host "Release built: $sourceZip" -ForegroundColor Green
Write-Host "Manifest: $manifestPath"
