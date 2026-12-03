@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
REM Roll back web (Cloudflare) and Apps Script to the previous version. Options: --web --gas
where node >nul 2>nul
if errorlevel 1 (
  echo  STOP. Node.js is not installed. Get version 20 or newer from https://nodejs.org
  goto :end
)
echo  This rolls back the LIVE web and Apps Script to the previous version.
set /p ANS=Type YES to continue: 
if /i not "%ANS%"=="YES" goto :end
node scripts\rollback.mjs %*
:end
echo.
pause
endlocal
