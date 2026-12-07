@echo off
title boxxtool Camper Configurator (lokal)
cd /d "%~dp0"

where npm >nul 2>nul
if errorlevel 1 (
  echo Node.js ist nicht installiert: https://nodejs.org
  pause
  exit /b 1
)

if not exist node_modules (
  echo Installiere Abhaengigkeiten ...
  call npm install
  if errorlevel 1 (
    pause
    exit /b 1
  )
)

echo.
echo Konfigurator laeuft auf http://localhost:5173
echo Fenster schliessen oder Strg+C beendet den Server.
echo.
call npm run dev -- --open
pause
