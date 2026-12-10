param(
  [int]$Port = 8890,
  [switch]$Open
)
$ErrorActionPreference = 'Stop'
$env:QWEN_WEBUI_PORT = "$Port"
if ($Open) {
  Start-Process "http://127.0.0.1:$Port"
}
& node (Join-Path $PSScriptRoot 'server.js')
