@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
REM Check only. Changes nothing.
where node >nul 2>nul
if errorlevel 1 (
  echo  STOP. Node.js is not installed. Get version 20 or newer from https://nodejs.org
  goto :end
)
node scripts\push.mjs --check
:end
echo.
pause
endlocal
