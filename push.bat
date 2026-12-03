@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
REM Push everything: Supabase, Apps Script, Sheet, Drive, GitHub, Cloudflare, backup. Options: --check --live -m "message" --skip-db --skip-gas --skip-git --skip-backup
where node >nul 2>nul
if errorlevel 1 (
  echo  STOP. Node.js is not installed. Get version 20 or newer from https://nodejs.org
  goto :end
)
node scripts\push.mjs %*
if errorlevel 1 (
  echo.
  echo  Stopped. Read the STOP line above. Later steps did not run.
)
:end
echo.
pause
endlocal
