@echo off
title Calendar Dashboard (local)
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js not found. Install it from https://nodejs.org then run this file again.
  pause
  exit /b 1
)
if not exist node_modules (
  echo Installing packages...
  call npm install
)
echo Starting dev server... (close this window to stop)
call npm run dev -- --open
pause
