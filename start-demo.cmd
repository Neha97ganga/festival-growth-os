@echo off
rem One-click local demo: installs if needed, builds, starts the server and opens the browser.
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js 20.19 or newer is required: https://nodejs.org & pause & exit /b 1)
if not exist node_modules call npm ci || goto :fail
call npm run build || goto :fail
if "%PORT%"=="" set PORT=5000
start "" /min cmd /c "timeout /t 3 >nul & start http://localhost:%PORT%"
echo Press Ctrl+C to stop the demo.
node server/index.js
goto :eof
:fail
echo Setup failed. See the messages above.
pause
exit /b 1
