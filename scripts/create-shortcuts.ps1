param(
  [string]$Desktop = ''
)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot

if (-not $Desktop) {
  $Desktop = [Environment]::GetFolderPath([Environment+SpecialFolder]::DesktopDirectory)
}
if (-not (Test-Path -LiteralPath $Desktop)) {
  throw "Desktop directory not found: $Desktop"
}

$cmd = Join-Path $projectRoot 'Qwen4-35B-ME-Launcher.cmd'
if (-not (Test-Path -LiteralPath $cmd)) {
  throw "Missing launcher: $cmd"
}

$shell = New-Object -ComObject WScript.Shell
foreach ($target in @(
  (Join-Path $projectRoot 'Qwen4-35B-ME-Launcher.lnk'),
  (Join-Path $Desktop 'Qwen4-35B-ME-Launcher.lnk')
)) {
  $shortcut = $shell.CreateShortcut($target)
  $shortcut.TargetPath = $cmd
  $shortcut.WorkingDirectory = $projectRoot
  $shortcut.Description = '启动 Qwen4-35B-ME-Launcher 本地模型管理界面'
  $shortcut.IconLocation = "$env:SystemRoot\System32\imageres.dll,109"
  $shortcut.WindowStyle = 1
  $shortcut.Save()
  Write-Host "Created $target"
}
