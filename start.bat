@echo off
cd /d "%~dp0"
if exist .git (
  echo Sprawdzam aktualizacje z GitHuba...
  git pull --ff-only
)
start "" http://localhost:3000
node server.js
pause
