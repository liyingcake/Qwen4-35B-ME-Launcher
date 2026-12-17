@echo off
setlocal
chcp 65001 >nul
title Qwen4-35B-ME-Launcher
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-control.ps1"
if errorlevel 1 (
  echo.
  echo Qwen4-35B-ME-Launcher failed to start.
  pause
)
endlocal
