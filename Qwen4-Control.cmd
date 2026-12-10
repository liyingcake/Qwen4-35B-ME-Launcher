@echo off
setlocal
chcp 65001 >nul
title Qwen4 Control
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-control.ps1"
if errorlevel 1 (
  echo.
  echo Qwen4 Control failed to start.
  pause
)
endlocal
