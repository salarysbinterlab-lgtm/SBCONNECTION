@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
REM Open the web pages on this PC: http://127.0.0.1:5173
where node >nul 2>nul
if errorlevel 1 (
  echo  STOP. Node.js is not installed. Get version 20 or newer from https://nodejs.org
  goto :end
)
node scripts\gen-config.mjs
start "" http://127.0.0.1:5173
npx -y http-server@14 frontend -a 127.0.0.1 -p 5173 -c-1
:end
echo.
pause
endlocal
