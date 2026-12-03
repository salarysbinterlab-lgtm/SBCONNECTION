@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
REM First-time setup, step by step (safe to run again: finished steps are skipped)
where node >nul 2>nul
if errorlevel 1 (
  echo  STOP. Node.js is not installed. Get version 20 or newer from https://nodejs.org
  goto :end
)
node scripts\setup.mjs
:end
echo.
pause
endlocal
