@echo off
cd /d "%~dp0"
if exist .git (
  echo Sprawdzam aktualizacje z GitHuba...
  git pull --ff-only
)
start "" http://localhost:3000
:loop
node server.js
if %errorlevel%==42 goto loop
pause
