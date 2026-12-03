@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
REM Add one entry to _ai\CHANGELOG.txt
where node >nul 2>nul
if errorlevel 1 (
  echo  STOP. Node.js is not installed. Get version 20 or newer from https://nodejs.org
  goto :end
)
node scripts\changelog.mjs add
node scripts\changelog.mjs list
:end
echo.
pause
endlocal
