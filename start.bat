@echo off
title USCIS Case Status Checker
cd /d "%~dp0"

:: Check if node is available
where node >nul 2>nul
if %ERRORLEVEL% neq 0 (
    echo ERROR: Node.js is not installed or not in PATH.
    echo Please install Node.js from https://nodejs.org/
    pause
    exit /b 1
)

:: Install dependencies if node_modules doesn't exist
if not exist "node_modules" (
    echo Installing dependencies...
    npm install
)

:: Kill any existing server on port 3000
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :3000 ^| findstr LISTENING 2^>nul') do (
    taskkill /F /PID %%a >nul 2>nul
)

:: Start the server
echo Starting USCIS Case Status Checker...
echo.

:: Wait a moment then open browser
start "" /b cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:3000"

:: Run the server (this blocks until the server is stopped)
node server.js
