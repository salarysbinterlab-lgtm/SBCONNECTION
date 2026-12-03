@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
REM Go LIVE: push everything and put v3 on the real web address (v3 -> main).
where node >nul 2>nul
if errorlevel 1 (
  echo  STOP. Node.js is not installed. Get version 20 or newer from https://nodejs.org
  goto :end
)
echo.
echo  This puts v3 on the LIVE address used by every employee.
echo  Test on the preview address first (PUSH.bat).
set /p ANS=Type LIVE to continue: 
if /i not "%ANS%"=="LIVE" goto :end
node scripts\push.mjs --live %*
if errorlevel 1 (
  echo.
  echo  Stopped. Read the STOP line above. Later steps did not run.
)
:end
echo.
pause
endlocal
